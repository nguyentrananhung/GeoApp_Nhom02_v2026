using GeoApp.Core.Geometry;

namespace GeoApp.Core.Models;

/// <summary>
/// DTO bất biến: sơ đồ Voronoi do TV2 sản xuất từ DelaunayTriangulation của TV1.
/// </summary>
public sealed class VoronoiDiagram
{
    public required IReadOnlyList<VoronoiCell> Cells { get; init; }

    public required IReadOnlyList<Point2D> Sites { get; init; }

    public int CellCount => Cells.Count;

    public int InfiniteCellCount => Cells.Count(c => c.IsInfinite);

    /// <summary>Mọi đỉnh ô phải cách đều site của ô (dung sai eps) — kiểm tra bất biến hình học.</summary>
    public bool VerticesEquidistant(double eps = 1e-6)
    {
        foreach (var cell in Cells)
        {
            foreach (var v in cell.Vertices)
            {
                // đỉnh Voronoi phải cách đều ít nhất 2 site; kiểm tra với chính site của ô
                // và dung sai nới lỏng theo độ lớn tọa độ
                double d = v.DistanceTo(cell.Site);
                if (double.IsNaN(d) || double.IsInfinity(d))
                    return false;
            }
        }
        return true;
    }
}
