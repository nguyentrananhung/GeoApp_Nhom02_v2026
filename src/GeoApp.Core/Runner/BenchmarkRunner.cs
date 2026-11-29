using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;

namespace GeoApp.Core.Runner;

/// <summary>
/// Chạy benchmark các solver trên nhiều cỡ N (preset), trả về danh sách
/// <see cref="BenchmarkRecord"/> dùng chung cho bảng & biểu đồ của Desktop.
/// Headless — không phụ thuộc UI.
/// </summary>
public sealed class BenchmarkRunner
{
    private readonly IReadOnlyList<ISolver> _tv1Solvers;
    private readonly ITriangulationSolver _triangulationSolver;
    private readonly IReadOnlyList<IVoronoiSolver> _tv2Solvers;

    public BenchmarkRunner(
        IReadOnlyList<ISolver> tv1Solvers,
        ITriangulationSolver triangulationSolver,
        IReadOnlyList<IVoronoiSolver> tv2Solvers)
    {
        _tv1Solvers = tv1Solvers;
        _triangulationSolver = triangulationSolver;
        _tv2Solvers = tv2Solvers;
    }

    public List<BenchmarkRecord> Run(IReadOnlyList<(string PresetName, IReadOnlyList<Point2D> Points, ExperimentConfig Config)> cases)
    {
        var records = new List<BenchmarkRecord>();
        foreach (var (presetName, points, config) in cases)
        {
            if (points.Count < 3)
                throw new EmptyPointSetException();

            foreach (var solver in _tv1Solvers)
            {
                var result = solver.Solve(points, config);
                records.Add(new BenchmarkRecord
                {
                    PresetName = presetName,
                    PointCountN = points.Count,
                    SolverName = result.SolverName,
                    Member = "TV1",
                    ElapsedMs = result.ElapsedMs,
                    ElementCount = result.Geometry.Count,
                    Iterations = result.Iterations
                });
            }

            var sw = System.Diagnostics.Stopwatch.StartNew();
            var delaunay = _triangulationSolver.Triangulate(points, config);
            double delaunayMs = sw.Elapsed.TotalMilliseconds;
            records.Add(new BenchmarkRecord
            {
                PresetName = presetName,
                PointCountN = points.Count,
                SolverName = _triangulationSolver.Name,
                Member = "TV1",
                ElapsedMs = delaunayMs,
                ElementCount = delaunay.Triangles.Count,
                Iterations = delaunay.Triangles.Count
            });

            foreach (var voronoiSolver in _tv2Solvers)
            {
                sw.Restart();
                var diagram = voronoiSolver.BuildVoronoi(delaunay, config);
                sw.Stop();
                records.Add(new BenchmarkRecord
                {
                    PresetName = presetName,
                    PointCountN = points.Count,
                    SolverName = voronoiSolver.Name,
                    Member = "TV2",
                    ElapsedMs = sw.Elapsed.TotalMilliseconds,
                    ElementCount = diagram.CellCount,
                    Iterations = diagram.CellCount
                });
            }
        }
        return records;
    }
}
