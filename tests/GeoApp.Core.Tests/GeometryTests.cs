using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;

namespace GeoApp.Core.Tests;

public class GeometryTests
{
    [Fact]
    public void Triangle_Circumcircle_RightTriangle_ReturnsCorrectCenter()
    {
        var tri = new Triangle(new Point2D(0, 0), new Point2D(1, 0), new Point2D(0, 1));
        var (center, r2) = tri.Circumcircle();

        Assert.Equal(0.5, center.X, 9);
        Assert.Equal(0.5, center.Y, 9);
        Assert.Equal(0.5, r2, 9);
    }

    [Fact]
    public void Triangle_Circumcircle_Collinear_ReturnsInfiniteRadius()
    {
        var tri = new Triangle(new Point2D(0, 0), new Point2D(1, 1), new Point2D(2, 2));
        var (center, r2) = tri.Circumcircle();

        Assert.True(double.IsNaN(center.X));
        Assert.True(double.IsInfinity(r2));
    }

    [Fact]
    public void Triangle_ContainsPoint_InsideCircumcircle_ReturnsTrue()
    {
        var tri = new Triangle(new Point2D(0, 0), new Point2D(2, 0), new Point2D(0, 2));
        Assert.True(tri.ContainsPoint(new Point2D(0.5, 0.5)));
    }

    [Fact]
    public void Triangle_ContainsPoint_OutsideCircumcircle_ReturnsFalse()
    {
        var tri = new Triangle(new Point2D(0, 0), new Point2D(2, 0), new Point2D(0, 2));
        Assert.False(tri.ContainsPoint(new Point2D(3, 3)));
    }
}
