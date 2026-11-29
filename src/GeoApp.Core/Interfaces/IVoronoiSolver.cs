using GeoApp.Core.Models;

namespace GeoApp.Core.Interfaces;

/// <summary>
/// Hợp đồng của TV2: nhận DTO DelaunayTriangulation từ TV1 (không phụ thuộc lớp cụ thể của TV1)
/// và trả về DTO VoronoiDiagram.
/// </summary>
public interface IVoronoiSolver
{
    string Name { get; }

    VoronoiDiagram BuildVoronoi(DelaunayTriangulation triangulation, ExperimentConfig config);
}
