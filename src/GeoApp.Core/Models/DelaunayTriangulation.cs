using GeoApp.Core.Geometry;

namespace GeoApp.Core.Models;

/// <summary>
/// DTO bất biến: kết quả tam giác hóa Delaunay do TV1 sản xuất,
/// truyền sang TV2 qua Interface để tính 2 thuật toán sơ đồ Voronoi.
/// </summary>
public sealed class DelaunayTriangulation
{
    public required IReadOnlyList<Point2D> Sites { get; init; }

    public required IReadOnlyList<Triangle> Triangles { get; init; }

    public required int SourcePointCount { get; init; }

    public BoundingBox Bounds => BoundingBox.FromPoints(Sites);

    /// <summary>
    /// Kiểm tra tính chất Delaunay: không có site nào nằm thực sự bên trong đường tròn ngoại tiếp
    /// tam giác (ngoại trừ đỉnh của nó; điểm nằm trên biên đường tròn đồng viên vẫn hợp lệ).
    /// </summary>
    public bool IsValidDelaunay(double eps = 1e-9)
    {
        foreach (var tri in Triangles)
        {
            foreach (var site in Sites)
            {
                if (tri.HasVertexApprox(site, eps))
                    continue;
                if (tri.CircumcircleStrictlyContains(site, eps))
                    return false;
            }
        }
        return true;
    }
}
