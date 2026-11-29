namespace GeoApp.Core.Coordinates;

/// <summary>
/// Phân loại điểm địa lý trên bản đồ (hỗ trợ mở rộng tổng quát).
/// </summary>
public static class GeoPointCategories
{
    public const string FireStation = "FireStation";
    public const string PopulationPoint = "PopulationPoint";
    public const string Custom = "Custom";
}

/// <summary>
/// Điểm dữ liệu địa lý do người dùng đánh dấu hoặc nhập từ file.
/// </summary>
public sealed record GeoPointItem(
    string Id,
    GeographicCoordinate Coordinate,
    string Category = GeoPointCategories.FireStation,
    string Label = "");

/// <summary>
/// Khu vực phân tích dạng hình chữ nhật trên hệ tọa độ địa lý WGS84.
/// </summary>
public readonly record struct GeoBoundingBox
{
    public double MinLongitude { get; }
    public double MinLatitude { get; }
    public double MaxLongitude { get; }
    public double MaxLatitude { get; }

    public GeoBoundingBox(double minLongitude, double minLatitude, double maxLongitude, double maxLatitude)
    {
        var sw = new GeographicCoordinate(minLongitude, minLatitude);
        var ne = new GeographicCoordinate(maxLongitude, maxLatitude);
        if (sw.Longitude >= ne.Longitude || sw.Latitude >= ne.Latitude)
            throw new ArgumentException("Khu vực phân tích không hợp lệ: góc Tây-Nam phải nhỏ hơn góc Đông-Bắc.");

        MinLongitude = sw.Longitude;
        MinLatitude = sw.Latitude;
        MaxLongitude = ne.Longitude;
        MaxLatitude = ne.Latitude;
    }

    public GeographicCoordinate Center => new(
        (MinLongitude + MaxLongitude) * 0.5,
        (MinLatitude + MaxLatitude) * 0.5);

    public bool Contains(GeographicCoordinate c) =>
        c.Longitude >= MinLongitude && c.Longitude <= MaxLongitude &&
        c.Latitude >= MinLatitude && c.Latitude <= MaxLatitude;
}
