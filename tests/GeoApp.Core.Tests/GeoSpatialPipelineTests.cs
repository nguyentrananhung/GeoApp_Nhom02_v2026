using GeoApp.Core.Coordinates;
using GeoApp.Core.Geometry;
using GeoApp.Core.Models;
using GeoApp.Core.TV1.Solvers;
using GeoApp.Core.TV2.Solvers;
using GeoApp.IO;

namespace GeoApp.Core.Tests;

public sealed class GeoSpatialPipelineTests
{
    [Fact]
    public void PolygonClipper_ClipsSquareToBoundingBox()
    {
        var poly = new List<Point2D>
        {
            new(0, 0), new(100, 0), new(100, 100), new(0, 100)
        };
        var box = new BoundingBox(new Point2D(20, 30), new Point2D(80, 90));

        var clipped = PolygonClipper.ClipToBox(poly, box);
        double area = PolygonClipper.ComputeArea(clipped);

        Assert.Equal(4, clipped.Count);
        Assert.Equal(60.0 * 60.0, area, 6);
    }

    [Fact]
    public void GeoDataIO_CsvRoundTrip_PreservesPoints()
    {
        var items = new List<GeoPointItem>
        {
            new("1", new GeographicCoordinate(105.8542, 21.0285), GeoPointCategories.FireStation, "Trạm Hoàn Kiếm"),
            new("2", new GeographicCoordinate(105.8194, 21.0245), GeoPointCategories.PopulationPoint, "Khu dân cư Ba Đình")
        };

        string csv = GeoDataIO.ExportCsv(items);
        var parsed = GeoDataIO.ParseCsv(csv);

        Assert.Equal(2, parsed.Count);
        Assert.Equal(GeoPointCategories.FireStation, parsed[0].Category);
        Assert.Equal(GeoPointCategories.PopulationPoint, parsed[1].Category);
        Assert.InRange(Math.Abs(parsed[0].Coordinate.Longitude - 105.8542), 0, 1e-6);
        Assert.InRange(Math.Abs(parsed[1].Coordinate.Latitude - 21.0245), 0, 1e-6);
    }

    [Fact]
    public void GeoDataIO_GeoJsonRoundTrip_PreservesPointsAndArea()
    {
        var items = new List<GeoPointItem>
        {
            new("a1", new GeographicCoordinate(106.7009, 10.7769), GeoPointCategories.FireStation, "Trạm Q1"),
            new("a2", new GeographicCoordinate(106.6822, 10.7626), GeoPointCategories.FireStation, "Trạm Q5"),
            new("a3", new GeographicCoordinate(106.7100, 10.7900), GeoPointCategories.PopulationPoint, "KDC Bình Thạnh")
        };
        var area = new GeoBoundingBox(106.65, 10.74, 106.75, 10.82);

        string json = GeoDataIO.ExportGeoJson(items, area);
        var (parsedPoints, parsedArea) = GeoDataIO.ParseGeoJson(json);

        Assert.Equal(3, parsedPoints.Count);
        Assert.NotNull(parsedArea);
        Assert.InRange(Math.Abs(parsedArea!.Value.MinLongitude - area.MinLongitude), 0, 1e-6);
        Assert.InRange(Math.Abs(parsedArea.Value.MaxLatitude - area.MaxLatitude), 0, 1e-6);
    }

    [Fact]
    public void EndToEnd_GeoToUtm_GeometrySolvers_UtmToGeo_WorksCorrectly()
    {
        var geoPoints = new List<GeographicCoordinate>
        {
            new(105.8342, 21.0278),
            new(105.8542, 21.0285),
            new(105.8450, 21.0450),
            new(105.8250, 21.0150)
        };

        var converter = UtmCoordinateConverter.ForPoints(geoPoints);
        var planarPoints = geoPoints.Select(converter.ToPoint2D).ToList();
        var config = new ExperimentConfig { ToleranceEps = 1e-6 };

        var hull = ConvexHullCalculator.MonotoneChain(planarPoints, config.ToleranceEps);
        var delaunay = new DelaunaySolver().Triangulate(planarPoints, config);
        var voronoi = new VoronoiHalfPlaneSolver().BuildVoronoi(delaunay, config);

        var clipBox = BoundingBox.FromPoints(planarPoints).Expand(500.0);
        Assert.True(hull.VertexCount >= 3);
        Assert.True(delaunay.Triangles.Count >= 2);
        Assert.Equal(4, voronoi.CellCount);

        foreach (var cell in voronoi.Cells)
        {
            var clipped = PolygonClipper.ClipToBox(cell.Vertices, clipBox);
            Assert.True(clipped.Count >= 3);
            var geoVerts = clipped.Select(converter.ToGeographic).ToList();
            Assert.All(geoVerts, g => Assert.InRange(g.Longitude, 105.0, 106.5));
            Assert.All(geoVerts, g => Assert.InRange(g.Latitude, 20.5, 21.5));
        }
    }
}
