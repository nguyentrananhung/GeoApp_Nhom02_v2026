namespace GeoApp.Core.Geometry;

/// <summary>
/// Ô Voronoi bất biến: site phát + danh sách đỉnh (theo chiều) + cờ ô vô tận.
/// Dùng chung cho cả 2 thuật toán Voronoi của TV2.
/// </summary>
public sealed class VoronoiCell
{
    public Point2D Site { get; }

    public IReadOnlyList<Point2D> Vertices { get; }

    /// <summary>Các tia vô tận nếu ô là ô biên (hướng từ site ra vô cực).</summary>
    public IReadOnlyList<Ray2D> InfiniteRays { get; }

    public bool IsInfinite { get; }

    public VoronoiCell(Point2D site, IReadOnlyList<Point2D> vertices, bool isInfinite = false,
        IReadOnlyList<Ray2D>? infiniteRays = null)
    {
        Site = site;
        Vertices = (vertices ?? Array.Empty<Point2D>()).ToList().AsReadOnly();
        IsInfinite = isInfinite;
        InfiniteRays = (infiniteRays ?? Array.Empty<Ray2D>()).ToList().AsReadOnly();
    }

    public Polygon? ToPolygon() => Vertices.Count >= 3 ? new Polygon(Vertices) : null;

    public override string ToString() =>
        $"VoronoiCell(site={Site}, {Vertices.Count} đỉnh, vô tận={IsInfinite})";
}
