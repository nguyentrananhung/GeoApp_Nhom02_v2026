namespace GeoApp.Core.Geometry;

/// <summary>
/// Tia 2D bất biến: điểm gốc + hướng phát (dùng cho đỉnh Voronoi vô tận).
/// </summary>
public readonly record struct Ray2D
{
    public Point2D Origin { get; }

    public Vector2D Direction { get; }

    public Ray2D(Point2D origin, Vector2D direction)
    {
        if (Math.Abs(direction.LengthSquared) < 1e-24)
            throw new Exceptions.GeometryExceptionInvalidOperation("Hướng của tia không được rỗng.");
        Origin = origin;
        Direction = direction;
    }

    public static Ray2D operator +(Ray2D ray, Vector2D offset) =>
        new(ray.Origin + new Point2D(offset.X, offset.Y), ray.Direction);

    /// <summary>Điểm trên tia cách gốc đúng khoảng cách distance.</summary>
    public Point2D PointAt(double distance)
    {
        var unit = Direction.Normalized();
        return Origin + new Point2D(unit.X * distance, unit.Y * distance);
    }

    public override string ToString() => $"Ray({Origin}; {Direction.Normalized()})";
}
