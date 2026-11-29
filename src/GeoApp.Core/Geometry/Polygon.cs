namespace GeoApp.Core.Geometry;

/// <summary>
/// Đa giác 2D bất biến (danh sách đỉnh theo thứ tự, chỉ đọc từ ngoài).
/// Dùng chung để biểu diễn ô Voronoi hữu hạn và bao lồi.
/// </summary>
public sealed class Polygon
{
    public IReadOnlyList<Point2D> Vertices { get; }

    public Polygon(IReadOnlyList<Point2D> vertices)
    {
        if (vertices is null || vertices.Count < 3)
            throw new Exceptions.EmptyPointSetException();
        Vertices = vertices.ToList().AsReadOnly();
    }

    public int VertexCount => Vertices.Count;

    /// <summary>Diện tích có hướng (công thức shoelace).</summary>
    public double SignedArea
    {
        get
        {
            double sum = 0.0;
            for (int i = 0; i < Vertices.Count; i++)
            {
                var p = Vertices[i];
                var q = Vertices[(i + 1) % Vertices.Count];
                sum += p.X * q.Y - q.X * p.Y;
            }
            return 0.5 * sum;
        }
    }

    public double Area => Math.Abs(SignedArea);

    /// <summary>Kiểm tra điểm nằm trong đa giác lồi (dùng dấu cross, dung sai eps).</summary>
    public bool Contains(Point2D p, double eps = 1e-9)
    {
        int n = Vertices.Count;
        bool? sign = null;
        for (int i = 0; i < n; i++)
        {
            double cross = Point2D.Cross(Vertices[i], Vertices[(i + 1) % n], p);
            if (Math.Abs(cross) <= eps)
                continue;
            bool pos = cross > 0;
            if (sign is null)
                sign = pos;
            else if (sign.Value != pos)
                return false;
        }
        return true;
    }

    public override string ToString() => $"Polygon({VertexCount} đỉnh, diện tích {Area:0.####})";
}
