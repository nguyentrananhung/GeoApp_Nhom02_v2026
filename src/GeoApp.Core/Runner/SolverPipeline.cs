using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;

namespace GeoApp.Core.Runner;

/// <summary>
/// Pipeline liên thông TV1 → TV2: TV1 chạy Delaunay trả DTO,
/// TV2 nhận DTO qua IVoronoiSolver để tính sơ đồ Voronoi.
/// Chạy headless, không phụ thuộc UI. Cùng seed → kết quả trùng 100%.
/// </summary>
public sealed class SolverPipeline
{
    private readonly ITriangulationSolver _triangulationSolver; // TV1
    private readonly IVoronoiSolver _voronoiSolver;             // TV2

    public SolverPipeline(ITriangulationSolver triangulationSolver, IVoronoiSolver voronoiSolver)
    {
        _triangulationSolver = triangulationSolver ?? throw new ArgumentNullException(nameof(triangulationSolver));
        _voronoiSolver = voronoiSolver ?? throw new ArgumentNullException(nameof(voronoiSolver));
    }

    /// <summary>Chạy cả chuỗi TV1→TV2, trả về cả 2 DTO để so sánh/benchmark.</summary>
    public (DelaunayTriangulation Delaunay, VoronoiDiagram Voronoi, double TotalElapsedMs) Run(
        IReadOnlyList<Point2D> points, ExperimentConfig config)
    {
        if (points is null || points.Count < 3)
            throw new EmptyPointSetException();

        var sw = System.Diagnostics.Stopwatch.StartNew();

        var delaunay = _triangulationSolver.Triangulate(points, config);
        var voronoi = _voronoiSolver.BuildVoronoi(delaunay, config);

        sw.Stop();
        return (delaunay, voronoi, sw.Elapsed.TotalMilliseconds);
    }
}
