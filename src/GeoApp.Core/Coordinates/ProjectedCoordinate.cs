namespace GeoApp.Core.Coordinates;

/// <summary>
/// Tọa độ phẳng chiếu theo hệ quy chiếu xác định (đơn vị: mét).
/// </summary>
public readonly record struct ProjectedCoordinate
{
    public double X { get; }
    public double Y { get; }
    public string CrsCode { get; }

    public ProjectedCoordinate(double x, double y, string crsCode)
    {
        if (!double.IsFinite(x))
            throw new ArgumentOutOfRangeException(nameof(x), x, "Tọa độ X (mét) phải là số hữu hạn.");
        if (!double.IsFinite(y))
            throw new ArgumentOutOfRangeException(nameof(y), y, "Tọa độ Y (mét) phải là số hữu hạn.");
        ArgumentException.ThrowIfNullOrWhiteSpace(crsCode);

        X = x;
        Y = y;
        CrsCode = crsCode;
    }

    public override string ToString() => $"({X:0.##} m, {Y:0.##} m) [{CrsCode}]";
}
