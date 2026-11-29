using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;
using GeoApp.Core.TV1.Solvers;
using GeoApp.Core.TV2.Solvers;
using GeoApp.IO;

namespace GeoApp.Core.Tests;

public class DelaunayVoronoiSolverTests
{
    private readonly ExperimentConfig _config = new()
    {
        ToleranceEps = 1e-9,
        MaxIterations = 10000
    };

    [Fact]
    public void Delaunay_SquarePoints_ReturnsValidTriangulation()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(10, 0), new(10, 10), new(0, 10)
        };
        var solver = new DelaunaySolver();
        var result = solver.Solve(points, _config);

        Assert.Equal(2, result.Geometry.Count);
    }

    [Fact]
    public void Delaunay_TrianglePoints_ReturnsSingleTriangle()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(10, 0), new(5, 10)
        };
        var solver = new DelaunaySolver();
        var result = solver.Solve(points, _config);

        Assert.Equal(1, result.Geometry.Count);
    }

    [Fact]
    public void Delaunay_DuplicatePoints_HandlesCorrectly()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(10, 0), new(10, 10), new(0, 10),
            new(0, 0), new(10, 10)
        };
        var solver = new DelaunaySolver();
        var result = solver.Solve(points, _config);

        Assert.Equal(2, result.Geometry.Count);
    }

    [Fact]
    public void Delaunay_CollinearPoints_ThrowsCollinearPointsException()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(1, 1), new(2, 2)
        };
        var solver = new DelaunaySolver();

        // CollinearPointsException kế thừa EmptyPointSetException —
        // kiểm tra cả loại chính xác lẫn tính tương thích ngược với catch cũ.
        var ex = Assert.Throws<CollinearPointsException>(() => solver.Solve(points, _config));
        Assert.IsAssignableFrom<EmptyPointSetException>(ex);
    }

    [Fact]
    public void Voronoi_SquarePoints_ReturnsFourCells()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(10, 0), new(10, 10), new(0, 10)
        };
        var solver = new VoronoiSolver();
        var result = solver.Solve(points, _config);

        Assert.Equal(4, result.Geometry.Count);
    }

    [Fact]
    public void Voronoi_CellsCoverAllSites()
    {
        var points = PointGenerator.Generate(20, "uniform", 999);
        var solver = new VoronoiSolver();
        var result = solver.Solve(points, _config);

        Assert.Equal(points.Count, result.Geometry.Count);
    }

    [Fact]
    public void Delaunay_Performance_ReturnsQuickly()
    {
        var points = PointGenerator.Generate(200, "uniform", 456);
        var solver = new DelaunaySolver();

        var result = solver.Solve(points, _config);

        Assert.True(result.ElapsedMs < 5000);
        Assert.True(result.Geometry.Count > 0);
    }

    [Fact]
    public void Voronoi_Performance_ReturnsQuickly()
    {
        var points = PointGenerator.Generate(100, "uniform", 789);
        var solver = new VoronoiSolver();

        var result = solver.Solve(points, _config);

        Assert.True(result.ElapsedMs < 5000);
        Assert.Equal(points.Count, result.Geometry.Count);
    }

    [Fact]
    public void VoronoiFromDelaunay_InfiniteCells_AreClippedToClosedPolygons()
    {
        var points = PointGenerator.Generate(30, "uniform", 2026);
        var delaunay = new DelaunaySolver().Triangulate(points, _config);
        var diagram = new VoronoiFromDelaunaySolver().BuildVoronoi(delaunay, _config);

        Assert.Equal(points.Count, diagram.CellCount);
        Assert.True(diagram.InfiniteCellCount > 0);
        Assert.All(diagram.Cells, cell =>
        {
            Assert.True(cell.Vertices.Count >= 3, $"Ô của site {cell.Site} có ít hơn 3 đỉnh.");
            Assert.NotNull(cell.ToPolygon());
        });
    }

    [Theory]
    [InlineData("circle", 120)]
    [InlineData("grid", 36)]
    [InlineData("grid", 100)]
    [InlineData("uniform", 100)]
    public void Delaunay_AllDatasets_ProducesValidDelaunayWithoutDegenerateTriangles(string distribution, int count)
    {
        var points = PointGenerator.Generate(count, distribution, 2026);
        var delaunay = new DelaunaySolver().Triangulate(points, _config);

        Assert.True(delaunay.Triangles.Count > 0);
        Assert.All(delaunay.Triangles, t => Assert.True(t.Area > _config.ToleranceEps));
        Assert.True(delaunay.IsValidDelaunay(_config.ToleranceEps));
    }

    [Fact]
    public void VoronoiFromDelaunay_Grid_DeduplicatesCocircularCircumcentersAndClipsBoundary()
    {
        var points = PointGenerator.Generate(36, "grid", 2026);
        var delaunay = new DelaunaySolver().Triangulate(points, _config);
        var diagram = new VoronoiFromDelaunaySolver().BuildVoronoi(delaunay, _config);

        Assert.Equal(36, diagram.CellCount);
        Assert.All(diagram.Cells, cell =>
        {
            Assert.True(cell.Vertices.Count >= 3);
            Assert.NotNull(cell.ToPolygon());
            for (int i = 0; i < cell.Vertices.Count; i++)
            {
                var next = cell.Vertices[(i + 1) % cell.Vertices.Count];
                Assert.False(cell.Vertices[i].ApproxEquals(next, _config.ToleranceEps));
            }
        });
    }
}
