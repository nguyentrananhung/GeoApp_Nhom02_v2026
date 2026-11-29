using GeoApp.Core.Geometry;
using GeoApp.Core.Models;
using GeoApp.Core.Runner;
using GeoApp.Core.TV1.Solvers;
using GeoApp.Core.TV2.Solvers;

namespace GeoApp.Core.Tests;

public sealed class BenchmarkRunnerTests
{
    [Fact]
    public void Run_RecordsFailedAndSkippedAlgorithmsAndContinuesToOtherPresets()
    {
        var runner = new BenchmarkRunner(
            [new GrahamScanSolver(), new MonotoneChainSolver()],
            new DelaunaySolver(),
            [new VoronoiFromDelaunaySolver(), new VoronoiHalfPlaneSolver()]);
        var config = new ExperimentConfig();
        Point2D[] triangle = [new(0, 0), new(4, 0), new(0, 4)];
        Point2D[] collinear = [new(0, 0), new(4, 0), new(8, 0)];

        var results = runner.Run(
            [("first", triangle, config), ("collinear", collinear, config), ("last", triangle, config)],
            continueOnGeometryError: true);

        Assert.Equal(15, results.Count);
        Assert.All(results.Where(row => row.PresetName != "collinear"),
            row => Assert.Equal(BenchmarkStatus.Completed, row.Status));

        var degenerate = results.Where(row => row.PresetName == "collinear").ToList();
        Assert.Equal(3, degenerate.Count(row => row.Member == "TV1" && row.Status == BenchmarkStatus.Failed));
        Assert.Equal(2, degenerate.Count(row => row.Member == "TV2" && row.Status == BenchmarkStatus.Skipped));
        Assert.All(degenerate, row => Assert.False(string.IsNullOrWhiteSpace(row.Message)));
    }
}
