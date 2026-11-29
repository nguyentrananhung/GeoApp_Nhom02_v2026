using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;
using GeoApp.Core.Runner;
using GeoApp.Core.TV1.Solvers;
using GeoApp.Core.TV2.Solvers;
using GeoApp.IO;

namespace GeoApp.Desktop;

public sealed class SimulationController
{
    public IReadOnlyList<Point2D> Points { get; private set; } = [];
    public ExperimentConfig Config { get; private set; } = new();
    public DelaunayTriangulation? Delaunay { get; private set; }
    public VoronoiDiagram? Voronoi1 { get; private set; }
    public VoronoiDiagram? Voronoi2 { get; private set; }
    public ConvexHull? Hull { get; private set; }
    public int CurrentStep { get; private set; }
    public const int TotalSteps = 4;

    private readonly ITriangulationSolver _triangulation = new DelaunaySolver();
    private readonly IVoronoiSolver _voronoiA = new VoronoiFromDelaunaySolver();
    private readonly IVoronoiSolver _voronoiB = new VoronoiHalfPlaneSolver();

    public void LoadPreset(string path)
    {
        var config = ConfigLoader.Load(path);
        Points = new PointGenerator(config).Load();
        Config = config;
        Reset();
    }

    public void Reset()
    {
        CurrentStep = 0;
        Delaunay = null;
        Voronoi1 = null;
        Voronoi2 = null;
        Hull = null;
    }

    public void Step()
    {
        if (Points.Count < 3 || CurrentStep >= TotalSteps)
            return;

        switch (++CurrentStep)
        {
            case 1:
                Hull = ConvexHullCalculator.MonotoneChain(Points, Config.ToleranceEps);
                break;
            case 2:
                Delaunay = _triangulation.Triangulate(Points, Config);
                break;
            case 3 when Delaunay is not null:
                Voronoi1 = _voronoiA.BuildVoronoi(Delaunay, Config);
                break;
            case 4 when Delaunay is not null:
                Voronoi2 = _voronoiB.BuildVoronoi(Delaunay, Config);
                break;
        }
    }

    public static List<BenchmarkRecord> RunBenchmark(string path)
    {
        var config = ConfigLoader.Load(path);
        var points = new PointGenerator(config).Load();
        var runner = new BenchmarkRunner(
            [new GrahamScanSolver(), new MonotoneChainSolver()],
            new DelaunaySolver(),
            [new VoronoiFromDelaunaySolver(), new VoronoiHalfPlaneSolver()]);
        return runner.Run([(config.ExperimentName, points, config)]);
    }
}
