using GeoApp.Core.Geometry;
using GeoApp.Core.Models;

namespace GeoApp.Core.Interfaces;

/// <summary>
/// Hợp đồng của TV1: nhận tập điểm, trả về DTO tam giác hóa Delaunay để chuyển cho TV2.
/// </summary>
public interface ITriangulationSolver
{
    string Name { get; }

    DelaunayTriangulation Triangulate(IReadOnlyList<Point2D> points, ExperimentConfig config);
}
