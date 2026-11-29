using GeoApp.Core.Coordinates;
using GeoApp.Core.Geometry;

namespace GeoApp.Core.Tests;

public sealed class CoordinateConverterTests
{
    [Theory]
    [InlineData(105.8542, 21.0285, 48, true, "EPSG:32648")]   // Hà Nội
    [InlineData(106.6297, 10.8231, 48, true, "EPSG:32648")]   // TP.HCM
    [InlineData(139.6917, 35.6895, 54, true, "EPSG:32654")]   // Tokyo
    [InlineData(-0.1276, 51.5072, 30, true, "EPSG:32630")]    // London
    [InlineData(151.2093, -33.8688, 56, false, "EPSG:32756")] // Sydney (Nam bán cầu)
    [InlineData(-74.0060, 40.7128, 18, true, "EPSG:32618")]   // New York
    public void ForRegion_SelectsAppropriateUtmZoneAndCrs(
        double lon, double lat, int expectedZone, bool expectedNorth, string expectedCrs)
    {
        var converter = UtmCoordinateConverter.ForRegion(new GeographicCoordinate(lon, lat));

        Assert.Equal(expectedZone, converter.Zone);
        Assert.Equal(expectedNorth, converter.IsNorthernHemisphere);
        Assert.Equal(expectedCrs, converter.CrsCode);
    }

    [Theory]
    [InlineData(105.8542, 21.0285)]   // Hà Nội
    [InlineData(106.7009, 10.7769)]   // TP.HCM
    [InlineData(139.6917, 35.6895)]   // Tokyo
    [InlineData(-0.1276, 51.5072)]    // London
    [InlineData(151.2093, -33.8688)]  // Sydney
    [InlineData(-74.0060, 40.7128)]   // New York
    [InlineData(0.0, 0.0)]            // Xích đạo - Kinh tuyến gốc
    public void ForwardAndInverse_RoundTripIsAccurate(double lon, double lat)
    {
        var original = new GeographicCoordinate(lon, lat);
        var converter = UtmCoordinateConverter.ForRegion(original);

        var projected = converter.ToProjected(original);
        var roundTrip = converter.ToGeographic(projected);

        Assert.Equal(converter.CrsCode, projected.CrsCode);
        Assert.InRange(Math.Abs(roundTrip.Longitude - original.Longitude), 0.0, 1e-8);
        Assert.InRange(Math.Abs(roundTrip.Latitude - original.Latitude), 0.0, 1e-8);

        // Kiểm tra qua Point2D
        Point2D p = converter.ToPoint2D(original);
        GeographicCoordinate fromPoint = converter.ToGeographic(p);
        Assert.InRange(Math.Abs(fromPoint.Longitude - original.Longitude), 0.0, 1e-8);
        Assert.InRange(Math.Abs(fromPoint.Latitude - original.Latitude), 0.0, 1e-8);
    }

    [Fact]
    public void ProjectedDistance_MatchesRealWorldMeters()
    {
        // Hai điểm tại Hà Nội cách nhau khoảng 1 km theo phương Bắc-Nam
        var p1 = new GeographicCoordinate(105.8542, 21.0285);
        var p2 = new GeographicCoordinate(105.8542, 21.0375); // ~0.009° vĩ độ ≈ 996.7 m
        var converter = UtmCoordinateConverter.ForPoints([p1, p2]);

        var m1 = converter.ToPoint2D(p1);
        var m2 = converter.ToPoint2D(p2);
        double distanceMeters = m1.DistanceTo(m2);

        Assert.InRange(distanceMeters, 990.0, 1005.0);
    }

    [Theory]
    [InlineData(-181.0, 10.0)]
    [InlineData(181.0, 10.0)]
    [InlineData(105.0, -91.0)]
    [InlineData(105.0, 91.0)]
    [InlineData(double.NaN, 10.0)]
    [InlineData(105.0, double.PositiveInfinity)]
    public void GeographicCoordinate_InvalidValues_Throws(double lon, double lat)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => new GeographicCoordinate(lon, lat));
    }

    [Fact]
    public void ToGeographic_MismatchedCrs_Throws()
    {
        var converter = new UtmCoordinateConverter(48, true);
        var wrongProjected = new ProjectedCoordinate(500000, 2300000, "EPSG:32649");

        Assert.Throws<ArgumentException>(() => converter.ToGeographic(wrongProjected));
    }
}
