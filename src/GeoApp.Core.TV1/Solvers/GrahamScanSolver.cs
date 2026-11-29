using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;

namespace GeoApp.Core.TV1.Solvers;

/// <summary>
/// TV1 — Convex Hull bằng Graham Scan — O(n log n).
/// Xử lý: điểm trùng, điểm thẳng hàng (collinear) theo quy ước bao lồi kín.
/// </summary>
public sealed class GrahamScanSolver : ISolver
{
    public string Name => "GrahamScan";

    public SolverResult Solve(IReadOnlyList<Point2D> points, ExperimentConfig config)
    {
        var hull = ComputeHull(points, config, out int iterations, out double elapsedMs);
        return new SolverResult
        {
            SolverName = Name,
            Geometry = hull.Vertices.Cast<object>().ToList(),
            ElapsedMs = elapsedMs,
            Iterations = iterations
        };
    }

    /// <summary>Tính bao lồi trả về Value Object dùng chung <see cref="ConvexHull"/>.</summary>
    public ConvexHull ComputeHull(IReadOnlyList<Point2D> points, ExperimentConfig config,
        out int iterations, out double elapsedMs)
    {
        if (points.Count < 3)
            throw new EmptyPointSetException();

        var stopwatch = System.Diagnostics.Stopwatch.StartNew();

        var unique = points.Distinct().ToList();
        if (unique.Count < 3)
            throw new EmptyPointSetException();

        // 1. Điểm neo P0: y nhỏ nhất, nếu bằng nhau x nhỏ nhất
        var p0 = unique.MinBy(p => (p.Y, p.X))!;

        // 2. Sắp xếp theo góc cực so với P0 (ngược chiều kim đồng hồ)
        // Dùng comparator cross product tuyệt đối (cross > 0 / < 0) thay cho Atan2 để đảm bảo
        // strict weak ordering bất biến theo tỉ lệ tọa độ (không bị sai số khi tọa độ rất lớn/nhỏ).
        // Các điểm cùng hướng (collinear) sẽ nằm liền kề và được gom ở bước 3.
        var sorted = unique
            .Where(p => p != p0)
            .OrderBy(p => p, Comparer<Point2D>.Create((a, b) =>
            {
                double cross = Point2D.Cross(p0, a, b);
                if (cross > 0.0) return -1;
                if (cross < 0.0) return 1;
                return a.DistanceSquaredTo(p0).CompareTo(b.DistanceSquaredTo(p0));
            }))
            .ToList();

        // 3. Gom các điểm cùng hướng từ p0 — giữ điểm xa nhất
        // Dùng cross product: hai điểm a, b cùng hướng từ p0 khi cross(p0,a,b) ≈ 0
        // và cùng bán phần không gian (tích vô hướng p0→a · p0→b ≥ 0).
        // Tránh tái dùng Atan2 trong inner loop, tránh sai số eps radian ↔ tọa độ.
        var filtered = new List<Point2D> { p0 };
        for (int i = 0; i < sorted.Count; )
        {
            int j = i;
            var farthest = sorted[i];
            double dxi = sorted[i].X - p0.X, dyi = sorted[i].Y - p0.Y;
            while (j < sorted.Count)
            {
                double dxj = sorted[j].X - p0.X, dyj = sorted[j].Y - p0.Y;
                // cross(p0→sorted[i], p0→sorted[j]) ≈ 0 → cùng đường thẳng qua p0
                double cross = dxi * dyj - dyi * dxj;
                // dot ≥ 0 → cùng chiều (không đối nhau qua p0)
                double dot = dxi * dxj + dyi * dyj;
                // Tolerance scale-independent: |cross|/(|a|*|b|) ≈ |sin θ| ≤ eps
                double len2i = dxi * dxi + dyi * dyi;
                double len2j = dxj * dxj + dyj * dyj;
                double scaledEps = config.ToleranceEps * Math.Max(1.0, Math.Sqrt(len2i * len2j));
                if (Math.Abs(cross) > scaledEps || dot < 0)
                    break;
                if (sorted[j].DistanceSquaredTo(p0) > farthest.DistanceSquaredTo(p0))
                    farthest = sorted[j];
                j++;
            }
            filtered.Add(farthest);
            i = j;
        }

        if (filtered.Count < 3)
            throw new CollinearPointsException();

        // 4. Quét stack Graham
        var stack = new List<Point2D> { filtered[0], filtered[1] };
        iterations = 0;

        for (int i = 2; i < filtered.Count; i++)
        {
            iterations++;
            while (stack.Count >= 2)
            {
                iterations++;
                var top = stack[^1];
                var nextToTop = stack[^2];
                double cross = Point2D.Cross(nextToTop, top, filtered[i]);
                if (cross > config.ToleranceEps)
                    break;
                stack.RemoveAt(stack.Count - 1); // collinear hoặc xuôi chiều kim đồng hồ → pop
            }
            stack.Add(filtered[i]);
        }

        if (stack.Count < 3)
            throw new CollinearPointsException();

        stopwatch.Stop();
        elapsedMs = stopwatch.Elapsed.TotalMilliseconds;
        return new ConvexHull(stack);
    }
}
