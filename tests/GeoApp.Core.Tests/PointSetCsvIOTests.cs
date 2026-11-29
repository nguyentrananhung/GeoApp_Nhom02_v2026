using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.IO;

namespace GeoApp.Core.Tests;

public class PointSetCsvIOTests
{
    [Fact]
    public void WriteThenRead_RoundTripsPoints()
    {
        string path = Path.Combine(Path.GetTempPath(), $"geoapp_test_{Guid.NewGuid():N}.csv");
        try
        {
            var points = new List<Point2D> { new(1.5, 2.5), new(-3.25, 0.0), new(10.0, 10.0) };

            PointSetCsvIO.WriteAll(path, points);
            var loaded = PointSetCsvIO.ReadAll(path);

            Assert.Equal(points, loaded);
        }
        finally
        {
            if (File.Exists(path)) File.Delete(path);
        }
    }

    [Fact]
    public void Read_MissingFile_ThrowsInvalidInput()
    {
        Assert.Throws<InvalidInputException>(() => PointSetCsvIO.ReadAll("khong/ton/tai.csv"));
    }

    [Fact]
    public void Read_NaNValue_ThrowsInvalidInput()
    {
        string path = Path.Combine(Path.GetTempPath(), $"geoapp_test_{Guid.NewGuid():N}.csv");
        try
        {
            File.WriteAllText(path, "x,y\nNaN,1.0\n1.0,2.0\n3.0,4.0\n");
            Assert.Throws<InvalidInputException>(() => PointSetCsvIO.ReadAll(path));
        }
        finally
        {
            if (File.Exists(path)) File.Delete(path);
        }
    }
}
