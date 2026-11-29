using GeoApp.Core.Geometry;
using GeoApp.Core.Models;

namespace GeoApp.Core.Interfaces;

/// <summary>
/// Hợp đồng chung cho mọi thuật toán (phân hệ TV1 và TV2 đều hiện thực).
/// </summary>
public interface ISolver
{
    string Name { get; }

    SolverResult Solve(IReadOnlyList<Point2D> points, ExperimentConfig config);
}
