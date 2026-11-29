using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;

namespace GeoApp.Core.TV2.Solvers;

/// <summary>
/// TV2 — Thuật toán Voronoi 1: đồ thị đối ngẫu của Delaunay.
/// Ô Voronoi của mỗi site = các tâm đường tròn ngoại tiếp của tam giác Delaunay chung đỉnh,
/// sắp theo góc quanh site. Nhận đầu vào là DTO <see cref="DelaunayTriangulation"/> từ TV1.
/// Độ phức tạp trung bình O(n log n).
///
/// Xử lý ô vô hạn (site trên bao lồi):
///   Tâm ngoại tiếp chỉ bao phủ góc < 2π → đa giác hở về phía vô tận.
///   Fix: với các site vô hạn, bắt đầu từ bounding box mở rộng và cắt bằng
///   đường trung trực tới tất cả láng giềng Delaunay — tương tự VoronoiHalfPlaneSolver
///   nhưng chỉ dùng các láng giềng trực tiếp trong đồ thị Delaunay (O(n) trung bình).
/// </summary>
public sealed class VoronoiFromDelaunaySolver : IVoronoiSolver
{
    public string Name => "VoronoiFromDelaunay";

    public VoronoiDiagram BuildVoronoi(DelaunayTriangulation triangulation, ExperimentConfig config)
    {
        ArgumentNullException.ThrowIfNull(triangulation);
        if (triangulation.Sites.Count < 3)
            throw new EmptyPointSetException();

        var triangles = triangulation.Triangles;
        double eps = config.ToleranceEps;

        // Map: site → các tam giác Delaunay chứa site
        var siteToTriangles = new Dictionary<Point2D, List<Triangle>>();
        foreach (var tri in triangles)
        {
            foreach (var v in new[] { tri.A, tri.B, tri.C })
            {
                if (!siteToTriangles.TryGetValue(v, out var list))
                    siteToTriangles[v] = list = new List<Triangle>();
                list.Add(tri);
            }
        }

        // Site nằm trên biên bao lồi (đỉnh hoặc cạnh thẳng hàng) ⇔ ô Voronoi vô tận
        var hull = ConvexHullCalculator.MonotoneChain(triangulation.Sites, eps);

        // Bounding box mở rộng dùng để clip các ô vô hạn
        var bb = BoundingBox.FromPoints(triangulation.Sites);
        double margin = Math.Max(bb.Diagonal * 2.0, 1.0);
        var expandedBb = bb.Expand(margin);

        var cells = new List<VoronoiCell>();
        foreach (var kvp in siteToTriangles)
        {
            var site = kvp.Key;
            var incidentTriangles = kvp.Value;
            bool isInfinite = hull.IsOnBoundary(site, eps);

            List<Point2D> polygon;

            if (!isInfinite)
            {
                // Ô nội tâm: tâm ngoại tiếp sắp theo góc tạo thành đa giác khép kín.
                // Loại bỏ các tâm trùng lặp (xảy ra khi 4 điểm đồng viên như trên lưới Grid).
                var rawCenters = incidentTriangles
                    .Select(t => t.Circumcircle().Center)
                    .Where(c => !double.IsNaN(c.X) && !double.IsInfinity(c.X))
                    .OrderBy(c => Math.Atan2(c.Y - site.Y, c.X - site.X))
                    .ToList();

                polygon = VoronoiHalfPlaneSolver.DeduplicateConsecutive(rawCenters, eps);
            }
            else
            {
                // Ô vô hạn (site trên bao lồi): đa giác tâm ngoại tiếp không khép kín.
                // Giải pháp: bắt đầu từ bounding box và cắt bằng đường trung trực
                // tới tất cả láng giềng Delaunay trực tiếp → đảm bảo đa giác khép kín.
                var delaunayNeighbors = incidentTriangles
                    .SelectMany(t => new[] { t.A, t.B, t.C })
                    .Where(v => !v.Equals(site))
                    .Distinct()
                    .ToList();

                polygon = new List<Point2D>
                {
                    expandedBb.Min,
                    new Point2D(expandedBb.Max.X, expandedBb.Min.Y),
                    expandedBb.Max,
                    new Point2D(expandedBb.Min.X, expandedBb.Max.Y)
                };

                foreach (var neighbor in delaunayNeighbors)
                {
                    polygon = VoronoiHalfPlaneSolver.ClipByBisector(polygon, site, neighbor, eps);
                    if (polygon.Count < 3)
                        break;
                }
            }

            cells.Add(new VoronoiCell(site, polygon, isInfinite));
        }

        return new VoronoiDiagram { Cells = cells, Sites = triangulation.Sites };
    }
}
