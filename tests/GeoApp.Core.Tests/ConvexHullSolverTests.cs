using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;
using GeoApp.Core.TV1.Solvers;
using GeoApp.IO;

namespace GeoApp.Core.Tests;

public class ConvexHullSolverTests
{
    private readonly ExperimentConfig _config = new()
    {
        ToleranceEps = 1e-9,
        MaxIterations = 10000
    };

    [Fact]
    public void GrahamScan_Square_ReturnsFourCorners()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(10, 0), new(10, 10), new(0, 10),
            new(5, 5)
        };
        var solver = new GrahamScanSolver();
        var result = solver.Solve(points, _config);

        Assert.Equal(4, result.Geometry.Count);
    }

    [Fact]
    public void MonotoneChain_Square_ReturnsFourCorners()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(10, 0), new(10, 10), new(0, 10),
            new(5, 5)
        };
        var solver = new MonotoneChainSolver();
        var result = solver.Solve(points, _config);

        Assert.Equal(4, result.Geometry.Count);
    }

    [Fact]
    public void GrahamScan_CollinearPoints_ThrowsOrReturnsLine()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(1, 1), new(2, 2), new(3, 3)
        };
        var solver = new GrahamScanSolver();
        var ex = Record.Exception(() => solver.Solve(points, _config));
        Assert.True(ex is EmptyPointSetException || ex is null);
    }

    [Fact]
    public void MonotoneChain_DuplicatePoints_HandlesCorrectly()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(10, 0), new(10, 10), new(0, 10),
            new(0, 0), new(10, 10)
        };
        var solver = new MonotoneChainSolver();
        var result = solver.Solve(points, _config);

        Assert.Equal(4, result.Geometry.Count);
    }

    [Fact]
    public void GrahamScan_LessThanThreePoints_ThrowsEmptyPointSet()
    {
        var points = new List<Point2D> { new(0, 0), new(1, 1) };
        var solver = new GrahamScanSolver();
        Assert.Throws<EmptyPointSetException>(() => solver.Solve(points, _config));
    }

    [Fact]
    public void MonotoneChain_LessThanThreePoints_ThrowsEmptyPointSet()
    {
        var points = new List<Point2D> { new(0, 0) };
        var solver = new MonotoneChainSolver();
        Assert.Throws<EmptyPointSetException>(() => solver.Solve(points, _config));
    }

    [Fact]
    public void BothSolvers_SameInput_ProduceSameHullSize()
    {
        var points = PointGenerator.Generate(50, "uniform", 42);
        var config = new ExperimentConfig { ToleranceEps = 1e-9, MaxIterations = 10000 };

        var g = new GrahamScanSolver();
        var m = new MonotoneChainSolver();

        var rg = g.Solve(points, config);
        var rm = m.Solve(points, config);

        Assert.Equal(rg.Geometry.Count, rm.Geometry.Count);
    }

    [Fact]
    public void GrahamScan_Performance_ReturnsQuickly()
    {
        var points = PointGenerator.Generate(500, "uniform", 123);
        var config = new ExperimentConfig { ToleranceEps = 1e-9, MaxIterations = 10000 };
        var solver = new GrahamScanSolver();

        var result = solver.Solve(points, config);

        Assert.True(result.ElapsedMs < 1000);
        Assert.True(result.Geometry.Count >= 3);
    }

    [Fact]
    public void GrahamScan_CollinearPoints_ThrowsCollinearPointsException()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(1, 1), new(2, 2), new(3, 3)
        };
        var solver = new GrahamScanSolver();
        var ex = Assert.Throws<CollinearPointsException>(() => solver.Solve(points, _config));
        Assert.IsAssignableFrom<EmptyPointSetException>(ex);
    }

    [Fact]
    public void GrahamScan_LargeUtmScaleCoordinates_MatchesMonotoneChain()
    {
        var points = PointGenerator.Generate(40, "uniform", 77)
            .Select(p => new Point2D(580000.0 + p.X * 100.0, 2320000.0 + p.Y * 100.0))
            .ToList();

        var graham = new GrahamScanSolver().Solve(points, _config);
        var monotone = new MonotoneChainSolver().Solve(points, _config);

        Assert.Equal(monotone.Geometry.Count, graham.Geometry.Count);
    }
}
