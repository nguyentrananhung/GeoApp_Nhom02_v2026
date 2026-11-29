using System.Globalization;
using System.Text.Json;
using GeoApp.Core.Coordinates;
using GeoApp.Core.Routing;

namespace GeoApp.IO;

/// <summary>
/// Tải dữ liệu mạng lưới đường giao thông thực tế từ OpenStreetMap (Overpass API)
/// và dựng đồ thị G = (V, E) trên hệ tọa độ phẳng UTM (mét).
/// </summary>
public static class OsmRoadNetworkLoader
{
    public static async Task<RoadGraph> FetchFromOverpassAsync(
        GeoBoundingBox area,
        ICoordinateConverter converter,
        HttpClient httpClient,
        CancellationToken cancellationToken = default)
    {
        string query = string.Create(CultureInfo.InvariantCulture,
            $"[out:json][timeout:25];way[\"highway\"~\"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$\"]({area.MinLatitude:0.#####},{area.MinLongitude:0.#####},{area.MaxLatitude:0.#####},{area.MaxLongitude:0.#####});out body;>;out skel qt;");

        string[] endpoints =
        [
            "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
            "https://overpass-api.de/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter"
        ];

        Exception? lastEx = null;
        foreach (var endpoint in endpoints)
        {
            try
            {
                using var cts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                cts.CancelAfter(TimeSpan.FromSeconds(25));

                using var req = new HttpRequestMessage(HttpMethod.Post, endpoint);
                req.Headers.UserAgent.ParseAdd("GeoApp-StudentProject/1.0");
                req.Headers.Accept.ParseAdd("*/*");
                req.Content = new FormUrlEncodedContent([new KeyValuePair<string, string>("data", query)]);

                using var response = await httpClient.SendAsync(req, cts.Token);
                response.EnsureSuccessStatusCode();

                string json = await response.Content.ReadAsStringAsync(cts.Token);
                return ParseOverpassJson(json, converter);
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

    public static RoadGraph LoadFromOverpassJsonFile(
        string filePath,
        ICoordinateConverter converter,
        string dataSourceLabel = "OpenStreetMap (Dữ liệu OSM cục bộ)")
    {
        string json = File.ReadAllText(filePath);
        return ParseOverpassJson(json, converter, dataSourceLabel);
    }

    public static RoadGraph ParseOverpassJson(
        string json,
        ICoordinateConverter converter,
        string dataSourceLabel = "OpenStreetMap (Overpass API)")
    {
        using var doc = JsonDocument.Parse(json);
        if (!doc.RootElement.TryGetProperty("elements", out var elements) || elements.ValueKind != JsonValueKind.Array)
            return new RoadGraph(converter.CrsCode, dataSourceLabel, hasReliableSpeedData: false);

        var rawNodes = new Dictionary<string, GeographicCoordinate>(StringComparer.Ordinal);
        var ways = new List<(string Id, List<string> NodeIds, RoadType RoadType, bool IsOneWay, bool ReverseOneWay, double SpeedMps, bool AllowsMotorVehicle, bool HasExplicitMaxSpeed)>();
        bool anyExplicitMaxSpeed = false;

        foreach (var el in elements.EnumerateArray())
        {
            string? type = el.TryGetProperty("type", out var tp) ? tp.GetString() : null;
            if (type == "node")
            {
                string id = el.GetProperty("id").ToString();
                double lat = el.GetProperty("lat").GetDouble();
                double lon = el.GetProperty("lon").GetDouble();
                rawNodes[id] = new GeographicCoordinate(lon, lat);
            }
            else if (type == "way" && el.TryGetProperty("nodes", out var nodeArr) && nodeArr.ValueKind == JsonValueKind.Array)
            {
                var nodeIds = nodeArr.EnumerateArray().Select(n => n.ToString()).ToList();
                if (nodeIds.Count < 2)
                    continue;

                var tags = el.TryGetProperty("tags", out var t) ? t : (JsonElement?)null;
                string highway = GetTag(tags, "highway") ?? "unclassified";
                var roadType = ParseRoadType(highway);

                string? access = GetTag(tags, "access");
                string? motorVehicle = GetTag(tags, "motor_vehicle");
                bool allowsMotor = roadType != RoadType.Footway
                    && !string.Equals(access, "no", StringComparison.OrdinalIgnoreCase)
                    && !string.Equals(access, "private", StringComparison.OrdinalIgnoreCase)
                    && !string.Equals(motorVehicle, "no", StringComparison.OrdinalIgnoreCase);

                if (!allowsMotor)
                    continue;

                string? oneway = GetTag(tags, "oneway");
                bool isOneWay = string.Equals(oneway, "yes", StringComparison.OrdinalIgnoreCase) ||
                                string.Equals(oneway, "1", StringComparison.OrdinalIgnoreCase) ||
                                string.Equals(oneway, "true", StringComparison.OrdinalIgnoreCase) ||
                                string.Equals(GetTag(tags, "junction"), "roundabout", StringComparison.OrdinalIgnoreCase);
                bool reverseOneWay = string.Equals(oneway, "-1", StringComparison.OrdinalIgnoreCase);
                if (reverseOneWay)
                    isOneWay = true;

                double? maxSpeedKmh = ParseMaxSpeedKmh(GetTag(tags, "maxspeed"));
                if (maxSpeedKmh.HasValue)
                    anyExplicitMaxSpeed = true;

                double speedMps = maxSpeedKmh.HasValue
                    ? maxSpeedKmh.Value / 3.6
                    : RoadGraph.DefaultSpeedMetersPerSecond(roadType);

                ways.Add((el.GetProperty("id").ToString(), nodeIds, roadType, isOneWay, reverseOneWay, speedMps, allowsMotor, maxSpeedKmh.HasValue));
            }
        }

        var graph = new RoadGraph(converter.CrsCode, dataSourceLabel, anyExplicitMaxSpeed);

        foreach (var way in ways)
        {
            for (int i = 0; i < way.NodeIds.Count; i++)
            {
                string nid = way.NodeIds[i];
                if (!graph.TryGetNode(nid, out _) && rawNodes.TryGetValue(nid, out var coord))
                {
                    graph.AddNode(new RoadNode(nid, coord, converter.ToPoint2D(coord)));
                }
            }

            for (int i = 0; i < way.NodeIds.Count - 1; i++)
            {
                string uId = way.ReverseOneWay ? way.NodeIds[i + 1] : way.NodeIds[i];
                string vId = way.ReverseOneWay ? way.NodeIds[i] : way.NodeIds[i + 1];

                if (!graph.TryGetNode(uId, out var uNode) || !graph.TryGetNode(vId, out var vNode))
                    continue;

                double distMeters = uNode.PlanarMeters.DistanceTo(vNode.PlanarMeters);
                double seconds = distMeters / Math.Max(way.SpeedMps, 1.0);

                graph.AddEdge(new RoadEdge(
                    $"{way.Id}_{i}",
                    uId,
                    vId,
                    distMeters,
                    seconds,
                    way.RoadType,
                    way.IsOneWay,
                    way.AllowsMotorVehicle));
            }
        }

        return graph;
    }

    /// <summary>
    /// Tạo mạng lưới đường dự phòng khi Overpass API không khả dụng (ngoại tuyến),
    /// gắn nhãn nguồn rõ ràng để không nhầm lẫn với dữ liệu OSM thực.
    /// </summary>
    public static RoadGraph BuildOfflineFallbackGrid(
        GeoBoundingBox area,
        IEnumerable<GeographicCoordinate> anchorCoordinates,
        ICoordinateConverter converter,
        int gridDivisions = 14)
    {
        var graph = new RoadGraph(converter.CrsCode, "Lưới đường dự phòng (ngoại tuyến - không có Overpass)", hasReliableSpeedData: false);

        double dLon = (area.MaxLongitude - area.MinLongitude) / gridDivisions;
        double dLat = (area.MaxLatitude - area.MinLatitude) / gridDivisions;

        var gridIds = new string[gridDivisions + 1, gridDivisions + 1];
        for (int ix = 0; ix <= gridDivisions; ix++)
        {
            for (int iy = 0; iy <= gridDivisions; iy++)
            {
                var coord = new GeographicCoordinate(
                    area.MinLongitude + ix * dLon,
                    area.MinLatitude + iy * dLat);
                string id = $"fb_{ix}_{iy}";
                gridIds[ix, iy] = id;
                graph.AddNode(new RoadNode(id, coord, converter.ToPoint2D(coord)));
            }
        }

        double speed = RoadGraph.DefaultSpeedMetersPerSecond(RoadType.Secondary);
        for (int ix = 0; ix <= gridDivisions; ix++)
        {
            for (int iy = 0; iy <= gridDivisions; iy++)
            {
                if (ix < gridDivisions)
                    Connect(graph, gridIds[ix, iy], gridIds[ix + 1, iy], RoadType.Secondary, speed);
                if (iy < gridDivisions)
                    Connect(graph, gridIds[ix, iy], gridIds[ix, iy + 1], RoadType.Secondary, speed);
            }
        }

        // Đường nối từ tọa độ thực tế tới cạnh đường sẽ được chiếu vuông góc trực tiếp trên đồ thị (SnapToNearestEdgeAndInsertVirtualNode)
        _ = anchorCoordinates;

        return graph;
    }

    private static void Connect(RoadGraph graph, string aId, string bId, RoadType type, double speedMps)
    {
        if (!graph.TryGetNode(aId, out var a) || !graph.TryGetNode(bId, out var b))
            return;
        double dist = a.PlanarMeters.DistanceTo(b.PlanarMeters);
        graph.AddEdge(new RoadEdge($"{aId}_{bId}", aId, bId, dist, dist / speedMps, type, IsOneWay: false, AllowsMotorVehicle: true));
    }

    private static RoadType ParseRoadType(string highway) => highway.ToLowerInvariant() switch
    {
        "motorway" or "motorway_link" => RoadType.Motorway,
        "trunk" or "trunk_link" => RoadType.Trunk,
        "primary" or "primary_link" => RoadType.Primary,
        "secondary" or "secondary_link" => RoadType.Secondary,
        "tertiary" or "tertiary_link" => RoadType.Tertiary,
        "residential" or "living_street" => RoadType.Residential,
        "service" => RoadType.Service,
        "footway" or "pedestrian" or "path" => RoadType.Footway,
        _ => RoadType.Unclassified
    };

    private static double? ParseMaxSpeedKmh(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return null;
        var digits = new string(raw.TakeWhile(c => char.IsDigit(c) || c == '.').ToArray());
        return double.TryParse(digits, NumberStyles.Float, CultureInfo.InvariantCulture, out double kmh) && kmh > 0
            ? kmh
            : null;
    }

    private static string? GetTag(JsonElement? tags, string key)
    {
        if (tags is null || !tags.Value.TryGetProperty(key, out var val))
            return null;
        return val.GetString();
    }
}
