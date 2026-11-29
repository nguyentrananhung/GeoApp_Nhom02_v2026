namespace GeoApp.Core.Geometry;

/// <summary>
/// Đường thẳng 2D bất biến biểu diễn bởi điểm gốc + vector chỉ phương.
/// Nạp chồng toán tử: + (dịch chuyển song song).
/// </summary>
public readonly record struct Line2D
{
    public Point2D Origin { get; }

    public Vector2D Direction { get; }

    public Line2D(Point2D origin, Vector2D direction)
    {
        if (Math.Abs(direction.LengthSquared) < 1e-24)
            throw new Exceptions.GeometryExceptionInvalidOperation("Vector chỉ phương của đường thẳng không được rỗng.");
        Origin = origin;
        Direction = direction;
    }

    public static Line2D Through(Point2D a, Point2D b)
    {
        var dir = Vector2D.FromPoints(a, b);
        if (dir.LengthSquared < 1e-24)
            throw new Exceptions.GeometryExceptionInvalidOperation("Hai điểm trùng nhau, không xác định được đường thẳng.");
        return new Line2D(a, dir);
    }

    /// <summary>Pháp tuyến đơn vị của đường thẳng.</summary>
    public Vector2D Normal => Direction.Perpendicular().Normalized();

    public static Line2D operator +(Line2D line, Vector2D offset) =>
        new(line.Origin + new Point2D(offset.X, offset.Y), line.Direction);

    /// <summary>Khoảng cách từ điểm p đến đường thẳng.</summary>
    public double DistanceTo(Point2D p) =>
        Math.Abs(Vector2D.Cross(Direction, Vector2D.FromPoints(Origin, p))) / Direction.Length;

    /// <summary>Giao điểm hai đường thẳng; ném lỗi nếu song song.</summary>
    public Point2D Intersect(Line2D other)
    {
        double d = Vector2D.Cross(Direction, other.Direction);
        if (Math.Abs(d) < 1e-15)
            throw new Exceptions.GeometryExceptionInvalidOperation("Hai đường thẳng song song hoặc trùng nhau.");
        double t = Vector2D.Cross(Vector2D.FromPoints(Origin, other.Origin), other.Direction) / d;
        return Origin + new Point2D(Direction.X * t, Direction.Y * t);
    }

    public override string ToString() => $"Line({Origin}; {Direction})";
}
