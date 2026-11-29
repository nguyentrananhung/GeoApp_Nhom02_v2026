namespace GeoApp.Core.Geometry;

/// <summary>
/// Hộp giới hạn trục song song (AABB) bất biến — dùng để vẽ lưới và tính super-triangle.
/// </summary>
public readonly record struct BoundingBox(Point2D Min, Point2D Max)
{
    public static BoundingBox FromPoints(IEnumerable<Point2D> points)
    {
        var list = points.ToList();
        if (list.Count == 0)
            throw new Exceptions.EmptyPointSetException();
        double minX = list.Min(p => p.X), maxX = list.Max(p => p.X);
        double minY = list.Min(p => p.Y), maxY = list.Max(p => p.Y);
        return new BoundingBox(new Point2D(minX, minY), new Point2D(maxX, maxY));
    }

    public double Width => Max.X - Min.X;

    public double Height => Max.Y - Min.Y;

    public Point2D Center => (Min + Max) * 0.5;

    public double Diagonal => Min.DistanceTo(Max);

    public bool Contains(Point2D p, double eps = 1e-9) =>
        p.X >= Min.X - eps && p.X <= Max.X + eps &&
        p.Y >= Min.Y - eps && p.Y <= Max.Y + eps;

    /// <summary>Mở rộng hộp thêm margin mỗi phía.</summary>
    public BoundingBox Expand(double margin) =>
        new(new Point2D(Min.X - margin, Min.Y - margin),
            new Point2D(Max.X + margin, Max.Y + margin));

    public override string ToString() => $"Box[{Min} .. {Max}]";
}
