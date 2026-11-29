using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;

namespace GeoApp.Core.TV2.Solvers;

/// <summary>
/// TV2 — Thuật toán Voronoi 2: cắt nửa mặt phẳng (Sutherland–Hodgman).
/// Ô Voronoi của site s = giao các nửa mặt phẳng gần s hơn site khác
/// (đường trung trực của s với mọi site khác), xuất phát từ bounding box mở rộng.
/// Nhận đầu vào là DTO <see cref="DelaunayTriangulation"/> từ TV1.
/// Độ phức tạp O(n²) worst-case.
/// </summary>
public sealed class VoronoiHalfPlaneSolver : IVoronoiSolver
{
    public string Name => "VoronoiHalfPlane";

    public VoronoiDiagram BuildVoronoi(DelaunayTriangulation triangulation, ExperimentConfig config)
    {
        ArgumentNullException.ThrowIfNull(triangulation);
        var sites = triangulation.Sites;
        if (sites.Count < 3)
            throw new EmptyPointSetException();

        double eps = config.ToleranceEps;
        var bounds = BoundingBox.FromPoints(sites).Expand(
            Math.Max(BoundingBox.FromPoints(sites).Diagonal * 2.0, 1.0));

        // Site trên biên bao lồi (kể cả điểm nằm trên cạnh thẳng hàng) ⇔ ô vô tận
        var hull = ConvexHullCalculator.MonotoneChain(sites, eps);

        var cells = new List<VoronoiCell>();
        foreach (var site in sites)
        {
            // Đa giác ban đầu = bounding box
            var poly = new List<Point2D>
            {
                bounds.Min,
                new Point2D(bounds.Max.X, bounds.Min.Y),
                bounds.Max,
                new Point2D(bounds.Min.X, bounds.Max.Y)
            };

            foreach (var other in sites)
            {
                if (other.Equals(site))
                    continue;
                poly = ClipByBisector(poly, site, other, eps);
                if (poly.Count < 3)
                    break;
            }

            bool isInfinite = hull.IsOnBoundary(site, eps) || (poly.Count >= 3 && TouchesBounds(poly, bounds, eps));
            cells.Add(new VoronoiCell(site, poly, isInfinite));
        }

        return new VoronoiDiagram { Cells = cells, Sites = sites };
    }

    /// <summary>
    /// Cắt đa giác lồi bằng nửa mặt phẳng "gần site hơn other":
    /// giữ các điểm p thỏa mãn (p - mid)·(other - site) <= 0 với mid là trung điểm site–other.
    /// </summary>
    internal static List<Point2D> ClipByBisector(List<Point2D> poly, Point2D site, Point2D other, double eps)
    {
        var mid = (site + other) * 0.5;
        var normal = Vector2D.FromPoints(site, other); // hướng từ site sang other

        double Side(Point2D p) => Vector2D.Dot(Vector2D.FromPoints(mid, p), normal);

        var result = new List<Point2D>();
        for (int i = 0; i < poly.Count; i++)
        {
            var curr = poly[i];
            var next = poly[(i + 1) % poly.Count];
            double sc = Side(curr);
            double sn = Side(next);

            bool currIn = sc <= eps;
            bool nextIn = sn <= eps;

            if (currIn)
                result.Add(curr);
            if (currIn != nextIn)
            {
                // Giao điểm đoạn curr→next với đường trung trực
                double t = sc / (sc - sn);
                result.Add(curr + (next - curr) * t);
            }
        }
        return DeduplicateConsecutive(result, eps);
    }

    internal static List<Point2D> DeduplicateConsecutive(IReadOnlyList<Point2D> vertices, double eps)
    {
        var clean = new List<Point2D>(vertices.Count);
        foreach (var v in vertices)
        {
            if (clean.Count == 0 || !v.ApproxEquals(clean[^1], eps))
                clean.Add(v);
        }
        if (clean.Count > 1 && clean[^1].ApproxEquals(clean[0], eps))
            clean.RemoveAt(clean.Count - 1);
        return clean;
    }

    private static bool TouchesBounds(List<Point2D> poly, BoundingBox bounds, double eps) =>
        poly.Any(p => p.ApproxEquals(bounds.Min, eps)
                   || p.ApproxEquals(bounds.Max, eps)
                   || p.ApproxEquals(new Point2D(bounds.Max.X, bounds.Min.Y), eps)
                   || p.ApproxEquals(new Point2D(bounds.Min.X, bounds.Max.Y), eps));
}
