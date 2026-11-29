namespace GeoApp.Core.Geometry;

/// <summary>
/// Tiện ích cắt đa giác theo hình chữ nhật giới hạn (Sutherland–Hodgman) và tính diện tích phẳng.
/// Dùng để giới hạn các ô Voronoi vào khu vực phân tích thực tế.
/// </summary>
public static class PolygonClipper
{
    public static IReadOnlyList<Point2D> ClipToBox(IReadOnlyList<Point2D> polygon, BoundingBox box, double eps = 1e-9)
    {
        if (polygon is null || polygon.Count < 3)
            return [];

        var output = polygon.ToList();

        output = ClipEdge(output, p => p.X >= box.Min.X - eps, (a, b) => IntersectX(a, b, box.Min.X));
        if (output.Count < 3) return [];

        output = ClipEdge(output, p => p.X <= box.Max.X + eps, (a, b) => IntersectX(a, b, box.Max.X));
        if (output.Count < 3) return [];

        output = ClipEdge(output, p => p.Y >= box.Min.Y - eps, (a, b) => IntersectY(a, b, box.Min.Y));
        if (output.Count < 3) return [];

        output = ClipEdge(output, p => p.Y <= box.Max.Y + eps, (a, b) => IntersectY(a, b, box.Max.Y));
        return output.Count >= 3 ? output : [];
    }

    public static double ComputeArea(IReadOnlyList<Point2D> polygon)
    {
        if (polygon is null || polygon.Count < 3)
            return 0.0;

        double sum = 0.0;
        for (int i = 0; i < polygon.Count; i++)
        {
            var curr = polygon[i];
            var next = polygon[(i + 1) % polygon.Count];
            sum += curr.X * next.Y - next.X * curr.Y;
        }
        return Math.Abs(sum) * 0.5;
    }

    private static List<Point2D> ClipEdge(
        List<Point2D> input,
        Func<Point2D, bool> isInside,
        Func<Point2D, Point2D, Point2D> intersect)
    {
        var result = new List<Point2D>();
        if (input.Count == 0)
            return result;

        var prev = input[^1];
        bool prevIn = isInside(prev);

        foreach (var curr in input)
        {
            bool currIn = isInside(curr);
            if (currIn)
            {
                if (!prevIn)
                    result.Add(intersect(prev, curr));
                result.Add(curr);
            }
            else if (prevIn)
            {
                result.Add(intersect(prev, curr));
            }

            prev = curr;
            prevIn = currIn;
        }

        return result;
    }

    private static Point2D IntersectX(Point2D a, Point2D b, double x)
    {
        double dx = b.X - a.X;
        if (Math.Abs(dx) < 1e-15)
            return new Point2D(x, a.Y);
        double t = (x - a.X) / dx;
        return new Point2D(x, a.Y + t * (b.Y - a.Y));
    }

    private static Point2D IntersectY(Point2D a, Point2D b, double y)
    {
        double dy = b.Y - a.Y;
        if (Math.Abs(dy) < 1e-15)
            return new Point2D(a.X, y);
        double t = (y - a.Y) / dy;
        return new Point2D(a.X + t * (b.X - a.X), y);
    }
}
