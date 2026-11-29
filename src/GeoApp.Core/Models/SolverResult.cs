namespace GeoApp.Core.Models;

/// <summary>Kết quả chạy một solver: tập điểm kết quả + số đo benchmark.</summary>
public sealed class SolverResult
{
    public required string SolverName { get; init; }
    public required IReadOnlyList<object> Geometry { get; init; }
    public double ElapsedMs { get; init; }
    public int Iterations { get; init; }
}
