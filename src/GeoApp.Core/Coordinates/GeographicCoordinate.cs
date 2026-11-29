namespace GeoApp.Core.Coordinates;

/// <summary>
/// Tọa độ địa lý theo hệ WGS84 (đơn vị: độ thập phân).
/// </summary>
public readonly record struct GeographicCoordinate
{
    public double Longitude { get; }
    public double Latitude { get; }

    public GeographicCoordinate(double longitude, double latitude)
    {
        if (!double.IsFinite(longitude) || longitude < -180.0 || longitude > 180.0)
            throw new ArgumentOutOfRangeException(nameof(longitude), longitude, "Kinh độ phải nằm trong khoảng [-180, 180].");
        if (!double.IsFinite(latitude) || latitude < -90.0 || latitude > 90.0)
            throw new ArgumentOutOfRangeException(nameof(latitude), latitude, "Vĩ độ phải nằm trong khoảng [-90, 90].");

        Longitude = longitude;
        Latitude = latitude;
    }

    public override string ToString() => $"({Longitude:0.######}°, {Latitude:0.######}°)";
}
