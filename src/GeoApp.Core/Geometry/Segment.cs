namespace GeoApp.Core.Geometry;

/// <summary>
/// Đoạn thẳng 2D, Value Object bất biến. Đỉnh A/B không đổi sau khi tạo.
/// Nạp chồng toán tử: ==, !=, + (dịch chuyển), * (co giãn từ gốc).
/// </summary>
public readonly record struct Segment(Point2D A, Point2D B)
{
    public double Length => A.DistanceTo(B);

    public Point2D Midpoint => (A + B) * 0.5;

    public Vector2D Direction => Vector2D.FromPoints(A, B);

    public static Segment operator +(Segment s, Vector2D offset) =>
        new(s.A + new Point2D(offset.X, offset.Y), s.B + new Point2D(offset.X, offset.Y));

    public static Segment operator *(Segment s, double k) =>
        new(s.A * k, s.B * k);

    /// <summary>Điểm có nằm trên đoạn (kể cả biên) với dung sai eps?</summary>
    public bool Contains(Point2D p, double eps = 1e-9)
    {
        double cross = Point2D.Cross(A, B, p);
        if (Math.Abs(cross) > eps * Math.Max(1.0, Length))
            return false;
        double dot = Vector2D.Dot(Vector2D.FromPoints(A, p), Vector2D.FromPoints(A, B));
        if (dot < -eps)
            return false;
        return dot <= Length * Length + eps;
    }

    public bool ApproxEquals(Segment other, double eps = 1e-9) =>
        (A.ApproxEquals(other.A, eps) && B.ApproxEquals(other.B, eps)) ||
        (A.ApproxEquals(other.B, eps) && B.ApproxEquals(other.A, eps));

    public override string ToString() => $"[{A} -> {B}]";
}
