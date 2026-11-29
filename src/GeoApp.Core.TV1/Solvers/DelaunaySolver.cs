using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;

namespace GeoApp.Core.TV1.Solvers;

/// <summary>
/// TV1 — Tam giác hóa Delaunay bằng Bowyer–Watson (incremental) — O(n²) worst-case.
/// Sản xuất DTO <see cref="DelaunayTriangulation"/> để chuyển cho TV2 qua Interface.
/// </summary>
public sealed class DelaunaySolver : ISolver, ITriangulationSolver
{
    public string Name => "DelaunayBowyerWatson";

    public SolverResult Solve(IReadOnlyList<Point2D> points, ExperimentConfig config)
    {
        var sw = System.Diagnostics.Stopwatch.StartNew();
        var dto = Triangulate(points, config);
        sw.Stop();
        return new SolverResult
        {
            SolverName = Name,
            Geometry = dto.Triangles.Cast<object>().ToList(),
            ElapsedMs = sw.Elapsed.TotalMilliseconds,
            Iterations = dto.Triangles.Count
        };
    }

    public DelaunayTriangulation Triangulate(IReadOnlyList<Point2D> points, ExperimentConfig config)
    {
        if (points.Count < 3)
            throw new EmptyPointSetException();

        var unique = points.Distinct().ToList();
        if (unique.Count < 3)
            throw new EmptyPointSetException();

        // Tập điểm thẳng hàng (hoặc trùng nhau) không tam giác hóa được
        var q0 = unique[0];
        var q1 = unique.First(p => !p.Equals(q0));
        if (unique.All(p => Math.Abs(Point2D.Cross(q0, q1, p)) <= config.ToleranceEps))
            throw new CollinearPointsException();

        var bounds = BoundingBox.FromPoints(unique);
        double delta = Math.Max(Math.Max(bounds.Width, bounds.Height), 1.0) * 100.0;

        // Super-triangle bao toàn bộ tập điểm
        var p1 = new Point2D(bounds.Min.X - 3 * delta, bounds.Min.Y - delta);
        var p2 = new Point2D(bounds.Center.X, bounds.Max.Y + 3 * delta);
        var p3 = new Point2D(bounds.Max.X + 3 * delta, bounds.Min.Y - delta);
        var superTriangle = new Triangle(p1, p2, p3);

        var triangles = new List<Triangle> { superTriangle };

        foreach (var point in unique)
        {
            var badTriangles = triangles
                .Where(t => t.CircumcircleContains(point, config.ToleranceEps))
                .ToList();

            // Cạnh biên của vùng bad = cạnh xuất hiện đúng 1 lần trong tập bad triangles
            // Dùng Dictionary đếm lần xuất hiện → O(B) thay vì vòng lặp lồng O(B²)
            var edgeCount = new Dictionary<(Point2D Lo, Point2D Hi), int>();
            foreach (var bad in badTriangles)
            {
                foreach (var edge in bad.Edges())
                {
                    // Chuẩn hóa cạnh (A,B) = (min,max) theo tọa độ để (A,B)==(B,A)
                    var key = NormalizeEdge(edge);
                    edgeCount[key] = edgeCount.GetValueOrDefault(key) + 1;
                }
            }
            var polygon = edgeCount
                .Where(kv => kv.Value == 1)
                .Select(kv => new Segment(kv.Key.Lo, kv.Key.Hi))
                .ToList();

            triangles.RemoveAll(t => badTriangles.Contains(t));
            foreach (var edge in polygon)
                triangles.Add(new Triangle(edge.A, edge.B, point));
        }

        triangles.RemoveAll(t => t.HasVertex(p1) || t.HasVertex(p2) || t.HasVertex(p3));

        return new DelaunayTriangulation
        {
            Sites = unique,
            Triangles = triangles,
            SourcePointCount = points.Count
        };
    }

    /// <summary>
    /// Chuẩn hóa cạnh (A,B) thành (Lo,Hi) theo thứ tự tọa độ
    /// để (A,B) và (B,A) cùng ra một key — dùng trong Dictionary đếm cạnh O(B).
    /// </summary>
    private static (Point2D Lo, Point2D Hi) NormalizeEdge(Segment e)
    {
        bool aIsLo = e.A.X < e.B.X || (e.A.X == e.B.X && e.A.Y <= e.B.Y);
        return aIsLo ? (e.A, e.B) : (e.B, e.A);
    }
}
