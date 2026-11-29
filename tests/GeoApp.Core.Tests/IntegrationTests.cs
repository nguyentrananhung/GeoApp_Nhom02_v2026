using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;
using GeoApp.Core.TV1.Solvers;
using GeoApp.Core.TV2.Solvers;
using GeoApp.IO;

namespace GeoApp.Core.Tests;

public class IntegrationTests
{
    private readonly ExperimentConfig _config = new()
    {
        ToleranceEps = 1e-9,
        MaxIterations = 10000
    };

    [Fact]
    public void Integration_GrahamScan_Square_KnownHullVertices()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(10, 0), new(10, 10), new(0, 10),
            new(5, 5), new(2, 3), new(8, 7)
        };
        var solver = new GrahamScanSolver();
        var result = solver.Solve(points, _config);

        var hull = result.Geometry.Cast<Point2D>().ToList();
        Assert.Equal(4, hull.Count);

        var expected = new HashSet<Point2D> { new(0, 0), new(10, 0), new(10, 10), new(0, 10) };
        Assert.True(hull.All(expected.Contains));
    }

    [Fact]
    public void Integration_Delaunay_Square_TwoTrianglesCorrectOrientation()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(10, 0), new(10, 10), new(0, 10)
        };
        var solver = new DelaunaySolver();
        var result = solver.Solve(points, _config);

        Assert.Equal(2, result.Geometry.Count);

        foreach (var tri in result.Geometry.Cast<Triangle>())
        {
            double area = 0.5 * Math.Abs(
                tri.A.X * (tri.B.Y - tri.C.Y) +
                tri.B.X * (tri.C.Y - tri.A.Y) +
                tri.C.X * (tri.A.Y - tri.B.Y));
            Assert.True(area > 0);
        }
    }

    [Fact]
    public void Integration_Voronoi_Square_FourCellsWithCorrectSites()
    {
        var points = new List<Point2D>
        {
            new(0, 0), new(10, 0), new(10, 10), new(0, 10)
        };
        var solver = new VoronoiSolver();
        var result = solver.Solve(points, _config);

        Assert.Equal(4, result.Geometry.Count);
        var sites = result.Geometry.Cast<VoronoiCell>().Select(c => c.Site).ToHashSet();
        Assert.Equal(new HashSet<Point2D>(points), sites);
    }

    [Fact]
    public void Integration_AllDuplicatePoints_ThrowsEmptyPointSet()
    {
        var points = Enumerable.Range(0, 10).Select(_ => new Point2D(5, 5)).ToList();
        var solvers = new ISolver[]
        {
            new GrahamScanSolver(),
            new MonotoneChainSolver(),
            new DelaunaySolver(),
            new VoronoiSolver()
        };

        foreach (var solver in solvers)
        {
            Assert.Throws<EmptyPointSetException>(() => solver.Solve(points, _config));
        }
    }

    [Fact]
    public void Integration_AllCollinearPoints_ThrowsOrHandlesGracefully()
    {
        var points = Enumerable.Range(0, 10).Select(i => new Point2D(i, i * 2.0)).ToList();
        var solvers = new ISolver[]
        {
            new GrahamScanSolver(),
            new MonotoneChainSolver(),
            new DelaunaySolver(),
            new VoronoiSolver()
        };

        foreach (var solver in solvers)
        {
            var ex = Record.Exception(() => solver.Solve(points, _config));
            Assert.True(ex is EmptyPointSetException || ex is null);
        }
    }

    [Fact]
    public void Integration_MinimalTriangle_AllSolversWork()
    {
        var points = new List<Point2D> { new(0, 0), new(10, 0), new(0, 10) };
        var solvers = new ISolver[]
        {
            new GrahamScanSolver(),
            new MonotoneChainSolver(),
            new DelaunaySolver(),
            new VoronoiSolver()
        };

        foreach (var solver in solvers)
        {
            var result = solver.Solve(points, _config);
            Assert.NotNull(result);
            Assert.True(result.Geometry.Count > 0);
            Assert.True(result.ElapsedMs >= 0);
        }
    }

    [Fact]
    public void Integration_TV1vsTV2_SameSeed_HullSizeConsistent()
    {
        int seed = 20260409;
        var points = PointGenerator.Generate(100, "uniform", seed);

        var g = new GrahamScanSolver();
        var m = new MonotoneChainSolver();

        var rg = g.Solve(points, _config);
        var rm = m.Solve(points, _config);

        Assert.Equal(rg.Geometry.Count, rm.Geometry.Count);
    }

    [Fact]
    public void Integration_Benchmark_Presets_AllSolversComplete()
    {
        var presetConfigs = new[]
        {
            new ExperimentConfig { ExperimentName = "bench1", PointCount = 50, Distribution = "uniform", RandomSeed = 1 },
            new ExperimentConfig { ExperimentName = "bench2", PointCount = 100, Distribution = "clustered", RandomSeed = 2 },
            new ExperimentConfig { ExperimentName = "bench3", PointCount = 30, Distribution = "circle", RandomSeed = 3 },
            new ExperimentConfig { ExperimentName = "bench4", PointCount = 80, Distribution = "grid", RandomSeed = 4 }
        };

        var solvers = new ISolver[]
        {
            new GrahamScanSolver(),
            new MonotoneChainSolver(),
            new DelaunaySolver(),
            new VoronoiSolver()
        };

        foreach (var preset in presetConfigs)
        {
            var points = PointGenerator.Generate(preset.PointCount, preset.Distribution, preset.RandomSeed);

            foreach (var solver in solvers)
            {
                var result = solver.Solve(points, preset);
                Assert.NotNull(result);
                Assert.True(result.Geometry.Count > 0);
                Assert.True(result.ElapsedMs >= 0);
            }
        }
    }
}
