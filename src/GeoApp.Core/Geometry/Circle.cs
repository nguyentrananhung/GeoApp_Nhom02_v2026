namespace GeoApp.Core.Geometry;

/// <summary>
/// Đường tròn 2D bất biến (tâm + bán kính). Dùng cho đường tròn ngoại tiếp tam giác Delaunay.
/// Nạp chồng toán tử: ==, !=, * (co giãn từ gốc), + (dịch chuyển).
/// </summary>
public readonly record struct Circle
{
    public Point2D Center { get; }

    public double Radius { get; }

    public Circle(Point2D center, double radius)
    {
        if (double.IsNaN(radius) || double.IsNegativeInfinity(radius) || radius < 0.0)
            throw new Exceptions.GeometryExceptionInvalidOperation($"Bán kính đường tròn không hợp lệ: {radius}.");
        Center = center;
        Radius = radius;
    }

    /// <summary>Bình phương bán kính (hữu ích cho so sánh khoảng cách không cần sqrt).</summary>
    public double RadiusSquared => Radius * Radius;

    /// <summary>Hỗ trợ deconstruct: var (center, r2) = circle;</summary>
    public void Deconstruct(out Point2D center, out double radiusSquared)
    {
        center = Center;
        radiusSquared = RadiusSquared;
    }

    public double Area => Math.PI * Radius * Radius;

    public double Circumference => 2.0 * Math.PI * Radius;

    public static Circle operator +(Circle c, Vector2D offset) =>
        new(c.Center + new Point2D(offset.X, offset.Y), c.Radius);

    public static Circle operator *(Circle c, double k) => new(c.Center * k, c.Radius * k);

    /// <summary>Điểm có nằm trong/on đường tròn với dung sai eps?</summary>
    public bool Contains(Point2D p, double eps = 1e-9) =>
        p.DistanceTo(Center) <= Radius + eps;

    public bool ApproxEquals(Circle other, double eps = 1e-9) =>
        Center.ApproxEquals(other.Center, eps) && Math.Abs(Radius - other.Radius) <= eps;

    public override string ToString() => $"Circle(center={Center}, r={Radius:0.####})";
}
