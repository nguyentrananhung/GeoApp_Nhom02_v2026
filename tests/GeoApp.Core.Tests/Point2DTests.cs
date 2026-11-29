using GeoApp.Core.Geometry;

namespace GeoApp.Core.Tests;

public class Point2DTests
{
    [Fact]
    public void Cross_CounterClockwise_ReturnsPositive()
    {
        var o = new Point2D(0, 0);
        var a = new Point2D(1, 0);
        var b = new Point2D(0, 1);

        Assert.True(Point2D.Cross(o, a, b) > 0);
    }

    [Fact]
    public void DistanceTo_3_4_Triangle_Returns5()
    {
        var a = new Point2D(0, 0);
        var b = new Point2D(3, 4);

        Assert.Equal(5.0, a.DistanceTo(b), precision: 9);
    }
}
