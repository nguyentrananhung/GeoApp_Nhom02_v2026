using GeoApp.Core.Exceptions;
using GeoApp.IO;

namespace GeoApp.Core.Tests;

public class PointGeneratorTests
{
    [Fact]
    public void Generate_SameSeed_ProducesIdenticalPoints()
    {
        var a = PointGenerator.Generate(50, "uniform", 20260409);
        var b = PointGenerator.Generate(50, "uniform", 20260409);

        Assert.Equal(a.Count, b.Count);
        Assert.Equal(a, b);
    }

    [Fact]
    public void Generate_CountBelowThree_ThrowsInvalidInput()
    {
        Assert.Throws<InvalidInputException>(() => PointGenerator.Generate(2, "uniform", 1));
    }

    [Fact]
    public void Generate_InvalidDistribution_ThrowsInvalidInput()
    {
        Assert.Throws<InvalidInputException>(() => PointGenerator.Generate(10, "khong-ton-tai", 1));
    }
}
