namespace GeoApp.Core.Geometry;

/// <summary>
/// Value Object bất biến cho điểm 2D (đơn vị chuẩn hóa, không phụ thuộc UI).
/// Nạp chồng toán tử chuẩn: +, -, *, /, ==, !=, Contains kiểm tra dung sai.
/// </summary>
public readonly record struct Point2D(double X, double Y)
{
    public static Point2D Zero => new(0.0, 0.0);

    public static Point2D operator +(Point2D a, Point2D b) => new(a.X + b.X, a.Y + b.Y);

    public static Point2D operator -(Point2D a, Point2D b) => new(a.X - b.X, a.Y - b.Y);

    public static Point2D operator -(Point2D p) => new(-p.X, -p.Y);

    public static Point2D operator *(Point2D p, double k) => new(p.X * k, p.Y * k);

    public static Point2D operator *(double k, Point2D p) => p * k;

    public static Point2D operator /(Point2D p, double k)
    {
        if (Math.Abs(k) < 1e-15)
            throw new Exceptions.GeometryExceptionDivideByZero();
        return new(p.X / k, p.Y / k);
    }

    public double DistanceTo(Point2D other)
    {
        double dx = X - other.X;
        double dy = Y - other.Y;
        return Math.Sqrt(dx * dx + dy * dy);
    }

    public double DistanceSquaredTo(Point2D other)
    {
        double dx = X - other.X;
        double dy = Y - other.Y;
        return dx * dx + dy * dy;
    }

    /// <summary>Cross product (a - o) x (b - o): > 0 nếu o→a→b ngược chiều kim đồng hồ.</summary>
    public static double Cross(Point2D o, Point2D a, Point2D b) =>
        (a.X - o.X) * (b.Y - o.Y) - (a.Y - o.Y) * (b.X - o.X);

    /// <summary>So sánh xấp xỉ theo dung sai eps (không dùng == cho số thực).</summary>
    public bool ApproxEquals(Point2D other, double eps = 1e-9) =>
        Math.Abs(X - other.X) <= eps && Math.Abs(Y - other.Y) <= eps;

    public override string ToString() => $"({X:0.####}, {Y:0.####})";
}
