namespace GeoApp.Core.Geometry;

/// <summary>
/// Vector 2D bất biến — Value Object dùng chung TV1/TV2 (chuẩn hóa, ngắn gọn).
/// Nạp chồng toán tử: +, -, *, /, dot product, cross product, chuẩn hóa.
/// </summary>
public readonly record struct Vector2D(double X, double Y)
{
    public static Vector2D Zero => new(0.0, 0.0);

    public static Vector2D FromPoints(Point2D from, Point2D to) => new(to.X - from.X, to.Y - from.Y);

    public static Vector2D operator +(Vector2D a, Vector2D b) => new(a.X + b.X, a.Y + b.Y);

    public static Vector2D operator -(Vector2D a, Vector2D b) => new(a.X - b.X, a.Y - b.Y);

    public static Vector2D operator -(Vector2D v) => new(-v.X, -v.Y);

    public static Vector2D operator *(Vector2D v, double k) => new(v.X * k, v.Y * k);

    public static Vector2D operator *(double k, Vector2D v) => v * k;

    public static Vector2D operator /(Vector2D v, double k)
    {
        if (Math.Abs(k) < 1e-15)
            throw new Exceptions.GeometryExceptionDivideByZero();
        return new(v.X / k, v.Y / k);
    }

    /// <summary>Tích vô hướng (dot product).</summary>
    public static double Dot(Vector2D a, Vector2D b) => a.X * b.X + a.Y * b.Y;

    /// <summary>Tích có hướng 2D (z của cross product 3D): a x b.</summary>
    public static double Cross(Vector2D a, Vector2D b) => a.X * b.Y - a.Y * b.X;

    public double Length => Math.Sqrt(X * X + Y * Y);

    public double LengthSquared => X * X + Y * Y;

    public Vector2D Normalized()
    {
        double len = Length;
        if (len < 1e-15)
            throw new Exceptions.GeometryExceptionInvalidOperation("Không thể chuẩn hóa vector độ dài 0.");
        return this / len;
    }

    public Vector2D Perpendicular() => new(-Y, X);

    public bool ApproxEquals(Vector2D other, double eps = 1e-9) =>
        Math.Abs(X - other.X) <= eps && Math.Abs(Y - other.Y) <= eps;

    public override string ToString() => $"<{X:0.####}, {Y:0.####}>";
}
