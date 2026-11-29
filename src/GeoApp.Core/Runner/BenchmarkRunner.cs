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

    public List<BenchmarkRecord> Run(
        IReadOnlyList<(string PresetName, IReadOnlyList<Point2D> Points, ExperimentConfig Config)> cases,
        bool continueOnGeometryError = false)
    {
        var records = new List<BenchmarkRecord>();
        foreach (var (presetName, points, config) in cases)
        {
            if (points.Count < 3 && !continueOnGeometryError)
                throw new EmptyPointSetException();

            void AddRecord(string name, string member, double elapsedMs, int count, int iterations,
                BenchmarkStatus status = BenchmarkStatus.Completed, string? message = null) =>
                records.Add(new BenchmarkRecord
                {
                    PresetName = presetName,
                    PointCountN = points.Count,
                    SolverName = name,
                    Member = member,
                    ElapsedMs = elapsedMs,
                    ElementCount = count,
                    Iterations = iterations,
                    Status = status,
                    Message = message
                });

            void RunAlgorithm(string name, string member, Action measure)
            {
                try
                {
                    if (points.Count < 3)
                        throw new EmptyPointSetException();
                    measure();
                }
                catch (GeometryException ex) when (continueOnGeometryError)
                {
                    AddRecord(name, member, 0, 0, 0, BenchmarkStatus.Failed, ex.Message);
                }
            }

            foreach (var solver in _tv1Solvers)
            {
                RunAlgorithm(solver.Name, "TV1", () =>
                {
                    var result = solver.Solve(points, config);
                    AddRecord(result.SolverName, "TV1", result.ElapsedMs, result.Geometry.Count, result.Iterations);
                });
            }

            DelaunayTriangulation? delaunay = null;
            RunAlgorithm(_triangulationSolver.Name, "TV1", () =>
            {
                var sw = System.Diagnostics.Stopwatch.StartNew();
                delaunay = _triangulationSolver.Triangulate(points, config);
                sw.Stop();
                AddRecord(_triangulationSolver.Name, "TV1", sw.Elapsed.TotalMilliseconds,
                    delaunay.Triangles.Count, delaunay.Triangles.Count);
            });

            foreach (var voronoiSolver in _tv2Solvers)
            {
                if (delaunay is null)
                {
                    AddRecord(voronoiSolver.Name, "TV2", 0, 0, 0, BenchmarkStatus.Skipped,
                        "Cần kết quả tam giác hóa Delaunay.");
                    continue;
                }

                RunAlgorithm(voronoiSolver.Name, "TV2", () =>
                {
                    var sw = System.Diagnostics.Stopwatch.StartNew();
                    var diagram = voronoiSolver.BuildVoronoi(delaunay, config);
                    sw.Stop();
                    AddRecord(voronoiSolver.Name, "TV2", sw.Elapsed.TotalMilliseconds,
                        diagram.CellCount, diagram.CellCount);
                });
            }
        }
        return records;
    }
}
