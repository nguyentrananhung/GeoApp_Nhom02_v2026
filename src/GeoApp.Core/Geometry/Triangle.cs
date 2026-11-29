namespace GeoApp.Core.Geometry;

/// <summary>
/// Tam giác 2D bất biến (dùng chung cho Delaunay của TV1 và Voronoi của TV2).
/// Nạp chồng toán tử: ==, !=, + (dịch chuyển), * (co giãn từ gốc).
/// </summary>
public readonly record struct Triangle(Point2D A, Point2D B, Point2D C)
{
    public static Triangle operator +(Triangle t, Vector2D offset) =>
        new(t.A + new Point2D(offset.X, offset.Y),
            t.B + new Point2D(offset.X, offset.Y),
            t.C + new Point2D(offset.X, offset.Y));

    public static Triangle operator *(Triangle t, double k) => new(t.A * k, t.B * k, t.C * k);

    /// <summary>Diện tích có hướng (dương nếu A→B→C ngược chiều kim đồng hồ).</summary>
    public double SignedArea => 0.5 * Point2D.Cross(A, B, C);

    public double Area => Math.Abs(SignedArea);

    /// <summary>Đường tròn ngoại tiếp: tâm + bình phương bán kính (NaN nếu 3 điểm thẳng hàng).</summary>
    public Circle Circumcircle()
    {
        double d = 2 * (A.X * (B.Y - C.Y) + B.X * (C.Y - A.Y) + C.X * (A.Y - B.Y));
        if (Math.Abs(d) < 1e-12)
            return new Circle(new Point2D(double.NaN, double.NaN), double.PositiveInfinity);

        double ux = ((A.X * A.X + A.Y * A.Y) * (B.Y - C.Y) +
                     (B.X * B.X + B.Y * B.Y) * (C.Y - A.Y) +
                     (C.X * C.X + C.Y * C.Y) * (A.Y - B.Y)) / d;
        double uy = ((A.X * A.X + A.Y * A.Y) * (C.X - B.X) +
                     (B.X * B.X + B.Y * B.Y) * (A.X - C.X) +
                     (C.X * C.X + C.Y * C.Y) * (B.X - A.X)) / d;

        var center = new Point2D(ux, uy);
        return new Circle(center, Math.Sqrt(A.DistanceSquaredTo(center)));
    }

    /// <summary>Bí danh của <see cref="CircumcircleContains"/>: điểm có nằm trong đường tròn ngoại tiếp?</summary>
    public bool ContainsPoint(Point2D p, double eps = 1e-9) => CircumcircleContains(p, eps);

    /// <summary>Điểm p có nằm trong đường tròn ngoại tiếp (kể cả biên, dung sai eps)?</summary>
    public bool CircumcircleContains(Point2D p, double eps = 1e-9)
    {
        var circle = Circumcircle();
        if (double.IsNaN(circle.Center.X))
            return false;
        return p.DistanceSquaredTo(circle.Center) <= circle.Radius * circle.Radius + eps;
    }

    /// <summary>
    /// Điểm p có nằm THỰC SỰ BÊN TRONG đường tròn ngoại tiếp (không tính các điểm nằm trên biên,
    /// chẳng hạn 4 đỉnh hình vuông/lưới đồng viên)? Dùng để kiểm chứng điều kiện empty circumcircle Delaunay.
    /// </summary>
    public bool CircumcircleStrictlyContains(Point2D p, double eps = 1e-9)
    {
        var circle = Circumcircle();
        if (double.IsNaN(circle.Center.X))
            return false;
        double r2 = circle.Radius * circle.Radius;
        double scaledEps = eps * Math.Max(1.0, r2);
        return p.DistanceSquaredTo(circle.Center) < r2 - scaledEps;
    }

    public bool HasVertex(Point2D p) => A.Equals(p) || B.Equals(p) || C.Equals(p);

    public bool HasVertexApprox(Point2D p, double eps = 1e-9) =>
        A.ApproxEquals(p, eps) || B.ApproxEquals(p, eps) || C.ApproxEquals(p, eps);

    public IEnumerable<Segment> Edges()
    {
        yield return new Segment(A, B);
        yield return new Segment(B, C);
        yield return new Segment(C, A);
    }

    /// <summary>Trọng tâm tam giác.</summary>
    public Point2D Centroid => (A + B + C) / 3.0;

    public override string ToString() => $"Triangle({A}; {B}; {C})";
}
