using GeoApp.Core.Exceptions;

namespace GeoApp.Core.Geometry;

/// <summary>
/// Tiện ích tính bao lồi dùng chung (Monotone Chain) — nằm trong Core thuần,
/// cả TV1 (solver chính) và TV2 (phát hiện site trên biên) đều dùng.
/// </summary>
public static class ConvexHullCalculator
{
    public static ConvexHull MonotoneChain(IReadOnlyList<Point2D> points, double eps = 1e-9)
    {
        if (points.Count < 3)
            throw new EmptyPointSetException();

        var pts = points.Distinct().OrderBy(p => p.X).ThenBy(p => p.Y).ToList();
        if (pts.Count < 3)
            throw new EmptyPointSetException();

        int n = pts.Count;
        var lower = new List<Point2D>();
        var upper = new List<Point2D>();

        for (int i = 0; i < n; i++)
        {
            while (lower.Count >= 2 && Point2D.Cross(lower[^2], lower[^1], pts[i]) <= eps)
                lower.RemoveAt(lower.Count - 1);
            lower.Add(pts[i]);
        }

        for (int i = n - 1; i >= 0; i--)
        {
            while (upper.Count >= 2 && Point2D.Cross(upper[^2], upper[^1], pts[i]) <= eps)
                upper.RemoveAt(upper.Count - 1);
            upper.Add(pts[i]);
        }

        lower.RemoveAt(lower.Count - 1);
        upper.RemoveAt(upper.Count - 1);
        var hullVertices = lower.Concat(upper).ToList();
        if (hullVertices.Count < 3)
            throw new CollinearPointsException();
        return new ConvexHull(hullVertices);
    }
}
