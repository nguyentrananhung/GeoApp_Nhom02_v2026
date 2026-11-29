using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;

namespace GeoApp.Core.TV2.Solvers;

/// <summary>
/// TV2 — Solver giao diện chung (ISolver) cho sơ đồ Voronoi:
/// nhận tập điểm trực tiếp, chạy thuật toán cắt nửa mặt phẳng
/// (không cần tam giác hóa Delaunay) và trả về SolverResult chứa các VoronoiCell.
/// </summary>
public sealed class VoronoiSolver : ISolver
{
    private readonly IVoronoiSolver _inner = new VoronoiHalfPlaneSolver();

    public string Name => "Voronoi";

    public SolverResult Solve(IReadOnlyList<Point2D> points, ExperimentConfig config)
    {
        ArgumentNullException.ThrowIfNull(points);
        ArgumentNullException.ThrowIfNull(config);

        var unique = points.Distinct().ToList();
        if (unique.Count < 3)
            throw new EmptyPointSetException();

        var sw = System.Diagnostics.Stopwatch.StartNew();
        // Cắt nửa mặt phẳng chỉ dùng Sites — đóng gói thành DTO theo đúng hợp đồng TV1→TV2
        var dto = new DelaunayTriangulation
        {
            Sites = unique,
            Triangles = Array.Empty<Triangle>(),
            SourcePointCount = points.Count
        };
        var diagram = _inner.BuildVoronoi(dto, config);
        sw.Stop();

        return new SolverResult
        {
            SolverName = Name,
            Geometry = diagram.Cells.Cast<object>().ToList(),
            ElapsedMs = sw.Elapsed.TotalMilliseconds,
            Iterations = diagram.Cells.Count
        };
    }
}
