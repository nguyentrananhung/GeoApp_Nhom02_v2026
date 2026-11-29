using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using GeoApp.Core.Coordinates;

namespace GeoApp.IO;

/// <summary>
/// Đọc/ghi dữ liệu địa lý định dạng CSV (longitude, latitude) và GeoJSON.
/// </summary>
public static class GeoDataIO
{
    public static List<GeoPointItem> ParseCsv(string csvContent)
    {
        if (string.IsNullOrWhiteSpace(csvContent))
            return [];

        var lines = csvContent.Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (lines.Length == 0)
            return [];

        int lonIdx = 0, latIdx = 1, catIdx = 2, labelIdx = 3;
        int startLine = 0;

        var firstParts = SplitCsvLine(lines[0]);
        if (firstParts.Length >= 2 && !double.TryParse(firstParts[0], NumberStyles.Float, CultureInfo.InvariantCulture, out _))
        {
            startLine = 1;
            lonIdx = FindColumn(firstParts, "longitude", "lon", "lng", "x");
            latIdx = FindColumn(firstParts, "latitude", "lat", "y");
            catIdx = FindColumn(firstParts, "category", "type", "kind");
            labelIdx = FindColumn(firstParts, "label", "name", "title");

            if (lonIdx < 0 || latIdx < 0)
                throw new FormatException("File CSV phải có cột kinh độ (longitude/lon) và vĩ độ (latitude/lat).");
        }

        var result = new List<GeoPointItem>();
        for (int i = startLine; i < lines.Length; i++)
        {
            var parts = SplitCsvLine(lines[i]);
            if (parts.Length <= Math.Max(lonIdx, latIdx))
                continue;

            if (!double.TryParse(parts[lonIdx], NumberStyles.Float, CultureInfo.InvariantCulture, out double lon) ||
                !double.TryParse(parts[latIdx], NumberStyles.Float, CultureInfo.InvariantCulture, out double lat))
            {
                throw new FormatException($"Dòng {i + 1}: tọa độ không hợp lệ.");
            }

            string category = catIdx >= 0 && catIdx < parts.Length && !string.IsNullOrWhiteSpace(parts[catIdx])
                ? NormalizeCategory(parts[catIdx])
                : GeoPointCategories.FireStation;

            string label = labelIdx >= 0 && labelIdx < parts.Length
                ? parts[labelIdx].Trim()
                : $"Điểm #{result.Count + 1}";

            result.Add(new GeoPointItem(
                Guid.NewGuid().ToString("N")[..8],
                new GeographicCoordinate(lon, lat),
                category,
                label));
        }

        return result;
    }

    public static string ExportCsv(IEnumerable<GeoPointItem> points)
    {
        var sb = new StringBuilder();
        sb.AppendLine("longitude,latitude,category,label");
        foreach (var p in points)
        {
            sb.AppendLine(string.Create(CultureInfo.InvariantCulture,
                $"{p.Coordinate.Longitude:0.#######},{p.Coordinate.Latitude:0.#######},{EscapeCsv(p.Category)},{EscapeCsv(p.Label)}"));
        }
        return sb.ToString();
    }

    public static (List<GeoPointItem> Points, GeoBoundingBox? AnalysisArea) ParseGeoJson(string jsonContent)
    {
        if (string.IsNullOrWhiteSpace(jsonContent))
            return ([], null);

        using var doc = JsonDocument.Parse(jsonContent);
        var root = doc.RootElement;
        if (!root.TryGetProperty("type", out var typeProp) || typeProp.GetString() != "FeatureCollection")
            throw new FormatException("GeoJSON phải có type là 'FeatureCollection'.");

        if (!root.TryGetProperty("features", out var features) || features.ValueKind != JsonValueKind.Array)
            return ([], null);

        var points = new List<GeoPointItem>();
        GeoBoundingBox? area = null;

        foreach (var feature in features.EnumerateArray())
        {
            if (!feature.TryGetProperty("geometry", out var geom) || geom.ValueKind != JsonValueKind.Object)
                continue;

            string? geomType = geom.TryGetProperty("type", out var gt) ? gt.GetString() : null;
            if (!geom.TryGetProperty("coordinates", out var coords))
                continue;

            var props = feature.TryGetProperty("properties", out var p) && p.ValueKind == JsonValueKind.Object
                ? p
                : (JsonElement?)null;

            if (geomType == "Point" && coords.ValueKind == JsonValueKind.Array && coords.GetArrayLength() >= 2)
            {
                double lon = coords[0].GetDouble();
                double lat = coords[1].GetDouble();
                string category = GetStringProp(props, "category")
                    ?? GetStringProp(props, "type")
                    ?? GeoPointCategories.FireStation;
                string label = GetStringProp(props, "label")
                    ?? GetStringProp(props, "name")
                    ?? $"Điểm #{points.Count + 1}";

                points.Add(new GeoPointItem(
                    GetStringProp(props, "id") ?? Guid.NewGuid().ToString("N")[..8],
                    new GeographicCoordinate(lon, lat),
                    NormalizeCategory(category),
                    label));
            }
            else if (geomType == "Polygon" &&
                     string.Equals(GetStringProp(props, "role"), "analysisArea", StringComparison.OrdinalIgnoreCase) &&
                     coords.ValueKind == JsonValueKind.Array && coords.GetArrayLength() > 0)
            {
                var ring = coords[0];
                var lons = new List<double>();
                var lats = new List<double>();
                foreach (var pt in ring.EnumerateArray())
                {
                    if (pt.GetArrayLength() >= 2)
                    {
                        lons.Add(pt[0].GetDouble());
                        lats.Add(pt[1].GetDouble());
                    }
                }
                if (lons.Count >= 4)
                {
                    area = new GeoBoundingBox(lons.Min(), lats.Min(), lons.Max(), lats.Max());
                }
            }
        }

        return (points, area);
    }

    public static string ExportGeoJson(
        IEnumerable<GeoPointItem> points,
        GeoBoundingBox? analysisArea = null,
        IReadOnlyList<GeographicCoordinate>? hull = null,
        IReadOnlyList<(GeographicCoordinate A, GeographicCoordinate B)>? delaunayEdges = null,
        IReadOnlyList<(GeographicCoordinate Site, IReadOnlyList<GeographicCoordinate> Polygon, double AreaSqMeters)>? voronoiCells = null)
    {
        var features = new JsonArray();

        if (analysisArea is { } box)
        {
            features.Add(CreatePolygonFeature(
                [
                    new(box.MinLongitude, box.MinLatitude),
                    new(box.MaxLongitude, box.MinLatitude),
                    new(box.MaxLongitude, box.MaxLatitude),
                    new(box.MinLongitude, box.MaxLatitude)
                ],
                new JsonObject { ["role"] = "analysisArea" }));
        }

        foreach (var pt in points)
        {
            features.Add(new JsonObject
            {
                ["type"] = "Feature",
                ["geometry"] = new JsonObject
                {
                    ["type"] = "Point",
                    ["coordinates"] = new JsonArray(pt.Coordinate.Longitude, pt.Coordinate.Latitude)
                },
                ["properties"] = new JsonObject
                {
                    ["id"] = pt.Id,
                    ["category"] = pt.Category,
                    ["label"] = pt.Label
                }
            });
        }

        if (hull is { Count: >= 3 })
        {
            features.Add(CreatePolygonFeature(hull, new JsonObject { ["layer"] = "convexHull" }));
        }

        if (delaunayEdges is { Count: > 0 })
        {
            foreach (var (a, b) in delaunayEdges)
            {
                features.Add(new JsonObject
                {
                    ["type"] = "Feature",
                    ["geometry"] = new JsonObject
                    {
                        ["type"] = "LineString",
                        ["coordinates"] = new JsonArray(
                            new JsonArray(a.Longitude, a.Latitude),
                            new JsonArray(b.Longitude, b.Latitude))
                    },
                    ["properties"] = new JsonObject { ["layer"] = "delaunay" }
                });
            }
        }

        if (voronoiCells is { Count: > 0 })
        {
            foreach (var cell in voronoiCells.Where(c => c.Polygon.Count >= 3))
            {
                features.Add(CreatePolygonFeature(cell.Polygon, new JsonObject
                {
                    ["layer"] = "voronoi",
                    ["siteLongitude"] = cell.Site.Longitude,
                    ["siteLatitude"] = cell.Site.Latitude,
                    ["areaSqMeters"] = Math.Round(cell.AreaSqMeters, 2)
                }));
            }
        }

        var root = new JsonObject
        {
            ["type"] = "FeatureCollection",
            ["features"] = features
        };

        return root.ToJsonString(new JsonSerializerOptions { WriteIndented = true });
    }

    private static JsonObject CreatePolygonFeature(IReadOnlyList<GeographicCoordinate> vertices, JsonObject properties)
    {
        var ring = new JsonArray();
        foreach (var v in vertices)
            ring.Add(new JsonArray(v.Longitude, v.Latitude));
        if (vertices.Count > 0)
            ring.Add(new JsonArray(vertices[0].Longitude, vertices[0].Latitude));

        return new JsonObject
        {
            ["type"] = "Feature",
            ["geometry"] = new JsonObject
            {
                ["type"] = "Polygon",
                ["coordinates"] = new JsonArray(ring)
            },
            ["properties"] = properties
        };
    }

    private static string? GetStringProp(JsonElement? props, string name)
    {
        if (props is null || !props.Value.TryGetProperty(name, out var val))
            return null;
        return val.ValueKind == JsonValueKind.String ? val.GetString() : val.ToString();
    }

    private static string NormalizeCategory(string raw)
    {
        var trimmed = raw.Trim();
        if (trimmed.Equals(GeoPointCategories.FireStation, StringComparison.OrdinalIgnoreCase) ||
            trimmed.Equals("fire", StringComparison.OrdinalIgnoreCase))
            return GeoPointCategories.FireStation;

        if (trimmed.Equals(GeoPointCategories.PopulationPoint, StringComparison.OrdinalIgnoreCase) ||
            trimmed.Equals("population", StringComparison.OrdinalIgnoreCase))
            return GeoPointCategories.PopulationPoint;

        return string.IsNullOrWhiteSpace(trimmed) ? GeoPointCategories.Custom : trimmed;
    }

    private static int FindColumn(string[] headers, params string[] candidates)
    {
        for (int i = 0; i < headers.Length; i++)
        {
            var h = headers[i].Trim().Trim('"');
            if (candidates.Any(c => c.Equals(h, StringComparison.OrdinalIgnoreCase)))
                return i;
        }
        return -1;
    }

    private static string[] SplitCsvLine(string line) =>
        line.Split(',').Select(s => s.Trim().Trim('"')).ToArray();

    private static string EscapeCsv(string value) =>
        value.Contains(',') || value.Contains('"') ? $"\"{value.Replace("\"", "\"\"")}\"" : value;
}
