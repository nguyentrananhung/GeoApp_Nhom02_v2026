using System.Globalization;
using System.Text;
using System.Text.Json;
using GeoApp.Core.Coordinates;
using GeoApp.Core.Hospitals;

namespace GeoApp.IO;

/// <summary>
/// Đọc/ghi dữ liệu bệnh viện từ JSON, GeoJSON, CSV và Overpass API (OpenStreetMap).
/// Không tự tạo thông tin chuyên khoa cho dữ liệu OSM thiếu thông tin (đánh dấu Unverified).
/// </summary>
public static class HospitalDataIO
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        WriteIndented = true
    };

    public static List<Hospital> LoadFromJsonFile(string path)
    {
        if (!File.Exists(path))
            return [];

        string json = File.ReadAllText(path);
        var dtos = JsonSerializer.Deserialize<List<HospitalDto>>(json, JsonOptions) ?? [];
        return dtos.Select(FromDto).ToList();
    }

    public static List<Hospital> ParseCsv(string csvContent)
    {
        var points = GeoDataIO.ParseCsv(csvContent);
        return points.Select(p => new Hospital
        {
            Id = p.Id,
            Name = string.IsNullOrWhiteSpace(p.Label) ? $"Bệnh viện {p.Id}" : p.Label,
            Coordinate = p.Coordinate,
            DataSource = "CSV người dùng nhập",
            VerificationStatus = VerificationStatus.UserProvided,
            EmergencyCapability = new EmergencyCapability(null, null, VerificationStatus.Unverified, "Chưa xác minh từ CSV")
        }).ToList();
    }

    public static string ExportCsv(IEnumerable<Hospital> hospitals)
    {
        var sb = new StringBuilder();
        sb.AppendLine("longitude,latitude,name,address,specialties,verification");
        foreach (var h in hospitals)
        {
            string specs = string.Join(";", h.Specialties.Select(s => s.SpecialtyId));
            sb.AppendLine(string.Create(CultureInfo.InvariantCulture,
                $"{h.Coordinate.Longitude:0.#######},{h.Coordinate.Latitude:0.#######},\"{h.Name.Replace("\"", "\"\"")}\",\"{h.Address.Replace("\"", "\"\"")}\",\"{specs}\",{h.VerificationStatus}"));
        }
        return sb.ToString();
    }

    public static async Task<List<Hospital>> FetchFromOverpassAsync(
        GeoBoundingBox area,
        HttpClient httpClient,
        CancellationToken cancellationToken = default)
    {
        string query = string.Create(CultureInfo.InvariantCulture,
            $"[out:json][timeout:15];(node[\"amenity\"=\"hospital\"]({area.MinLatitude:0.#####},{area.MinLongitude:0.#####},{area.MaxLatitude:0.#####},{area.MaxLongitude:0.#####});way[\"amenity\"=\"hospital\"]({area.MinLatitude:0.#####},{area.MinLongitude:0.#####},{area.MaxLatitude:0.#####},{area.MaxLongitude:0.#####}););out center tags;");

        string json = await PostOverpassAsync(query, httpClient, cancellationToken);
        using var doc = JsonDocument.Parse(json);
        if (!doc.RootElement.TryGetProperty("elements", out var elements) || elements.ValueKind != JsonValueKind.Array)
            return [];

        var list = new List<Hospital>();
        foreach (var el in elements.EnumerateArray())
        {
            double? lat = el.TryGetProperty("lat", out var latProp) ? latProp.GetDouble() : null;
            double? lon = el.TryGetProperty("lon", out var lonProp) ? lonProp.GetDouble() : null;

            if ((lat is null || lon is null) && el.TryGetProperty("center", out var center))
            {
                lat = center.TryGetProperty("lat", out var cLat) ? cLat.GetDouble() : null;
                lon = center.TryGetProperty("lon", out var cLon) ? cLon.GetDouble() : null;
            }

            if (lat is null || lon is null)
                continue;

            var tags = el.TryGetProperty("tags", out var t) ? t : (JsonElement?)null;
            string? name = GetTag(tags, "name");
            if (string.IsNullOrWhiteSpace(name))
                continue;

            string id = "osm-" + el.GetProperty("id").ToString();
            string? emergencyTag = GetTag(tags, "emergency");
            bool? hasEmergency = emergencyTag switch
            {
                "yes" => true,
                "no" => false,
                _ => null
            };

            string address = string.Join(", ",
                new[] { GetTag(tags, "addr:housenumber"), GetTag(tags, "addr:street"), GetTag(tags, "addr:district"), GetTag(tags, "addr:city") }
                .Where(s => !string.IsNullOrWhiteSpace(s)));

            list.Add(new Hospital
            {
                Id = id,
                Name = name,
                Coordinate = new GeographicCoordinate(lon.Value, lat.Value),
                Address = address,
                OpeningHours = GetTag(tags, "opening_hours"),
                PhoneNumber = GetTag(tags, "phone") ?? GetTag(tags, "contact:phone"),
                DataSource = "OpenStreetMap (Overpass API)",
                VerificationStatus = VerificationStatus.Unverified,
                EmergencyCapability = new EmergencyCapability(
                    hasEmergency,
                    GetTag(tags, "opening_hours") == "24/7" ? true : null,
                    hasEmergency.HasValue ? VerificationStatus.Unverified : VerificationStatus.Unverified,
                    hasEmergency is null ? "OSM chưa có thông tin cấp cứu" : "Từ thẻ emergency của OSM")
            });
        }

        return list;
    }

    private static async Task<string> PostOverpassAsync(
        string query,
        HttpClient httpClient,
        CancellationToken cancellationToken)
    {
        string[] endpoints =
        [
            "https://overpass-api.de/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter"
        ];

        Exception? lastEx = null;
        foreach (var endpoint in endpoints)
        {
            try
            {
                using var cts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                cts.CancelAfter(TimeSpan.FromSeconds(8));

                using var req = new HttpRequestMessage(HttpMethod.Post, endpoint);
                req.Headers.UserAgent.ParseAdd("GeoApp-StudentProject/1.0");
                req.Headers.Accept.ParseAdd("application/json");
                req.Content = new FormUrlEncodedContent([new KeyValuePair<string, string>("data", query)]);

                using var response = await httpClient.SendAsync(req, cts.Token);
                response.EnsureSuccessStatusCode();
                return await response.Content.ReadAsStringAsync(cts.Token);
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or OperationCanceledException)
            {
                if (cancellationToken.IsCancellationRequested)
                    throw;
                lastEx = ex;
            }
        }

        throw lastEx ?? new HttpRequestException("Không thể kết nối tới Overpass API.");
    }

    private static string? GetTag(JsonElement? tags, string key)
    {
        if (tags is null || !tags.Value.TryGetProperty(key, out var val))
            return null;
        return val.GetString();
    }

    private static Hospital FromDto(HospitalDto dto)
    {
        return new Hospital
        {
            Id = dto.Id,
            Name = dto.Name,
            Coordinate = new GeographicCoordinate(dto.Longitude, dto.Latitude),
            Address = dto.Address ?? "",
            PhoneNumber = dto.PhoneNumber,
            OpeningHours = dto.OpeningHours,
            DataSource = dto.DataSource ?? "OpenStreetMap",
            VerificationStatus = ParseStatus(dto.VerificationStatus),
            EmergencyCapability = dto.EmergencyCapability is null
                ? new EmergencyCapability(null, null, VerificationStatus.Unverified)
                : new EmergencyCapability(
                    dto.EmergencyCapability.HasEmergencyRoom,
                    dto.EmergencyCapability.Supports24x7,
                    ParseStatus(dto.EmergencyCapability.VerificationStatus),
                    dto.EmergencyCapability.Notes ?? ""),
            Specialties = dto.Specialties?.Select(s => new HospitalSpecialty(
                s.SpecialtyId,
                s.HasSpecializedService,
                s.HasEmergencyCapability,
                ParseStatus(s.VerificationStatus))).ToList() ?? [],
            Services = dto.Services ?? []
        };
    }

    private static VerificationStatus ParseStatus(string? raw) =>
        Enum.TryParse<VerificationStatus>(raw, ignoreCase: true, out var status)
            ? status
            : VerificationStatus.Unverified;

    private sealed class HospitalDto
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public double Longitude { get; set; }
        public double Latitude { get; set; }
        public string? Address { get; set; }
        public string? PhoneNumber { get; set; }
        public string? OpeningHours { get; set; }
        public string? DataSource { get; set; }
        public string? VerificationStatus { get; set; }
        public EmergencyDto? EmergencyCapability { get; set; }
        public List<SpecialtyDto>? Specialties { get; set; }
        public List<string>? Services { get; set; }
    }

    private sealed class EmergencyDto
    {
        public bool? HasEmergencyRoom { get; set; }
        public bool? Supports24x7 { get; set; }
        public string? VerificationStatus { get; set; }
        public string? Notes { get; set; }
    }

    private sealed class SpecialtyDto
    {
        public string SpecialtyId { get; set; } = "";
        public bool? HasSpecializedService { get; set; }
        public bool? HasEmergencyCapability { get; set; }
        public string? VerificationStatus { get; set; }
    }
}
