namespace GeoApp.Core.Geometry;

/// <summary>
/// Bao lồi 2D bất biến — kết quả của các thuật toán TV1 (Graham Scan / Monotone Chain).
/// </summary>
public sealed class ConvexHull
{
    public IReadOnlyList<Point2D> Vertices { get; }

    public ConvexHull(IReadOnlyList<Point2D> vertices)
    {
        if (vertices is null || vertices.Count < 3)
            throw new Exceptions.EmptyPointSetException();
        Vertices = vertices.ToList().AsReadOnly();
    }

    public int VertexCount => Vertices.Count;

    public Polygon ToPolygon() => new(Vertices);

    public BoundingBox Bounds => BoundingBox.FromPoints(Vertices);

    /// <summary>Kiểm tra mọi điểm của tập có nằm trong bao lồi (dung sai eps).</summary>
    public bool ContainsAll(IReadOnlyList<Point2D> points, double eps = 1e-9) =>
        points.All(p => ToPolygon().Contains(p, eps));

    /// <summary>
    /// Điểm p có nằm trên biên bao lồi (đỉnh hoặc nằm trên cạnh giữa hai đỉnh)?
    /// Bao gồm cả các điểm cộng tuyến trên cạnh bao lồi (ô Voronoi của chúng là vô tận).
    /// </summary>
    public bool IsOnBoundary(Point2D p, double eps = 1e-9)
    {
        for (int i = 0; i < Vertices.Count; i++)
        {
            var edge = new Segment(Vertices[i], Vertices[(i + 1) % Vertices.Count]);
            if (edge.Contains(p, eps))
                return true;
        }
        return false;
    }

    public override string ToString() => $"ConvexHull({VertexCount} đỉnh)";
}
