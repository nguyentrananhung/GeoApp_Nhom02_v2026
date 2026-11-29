namespace GeoApp.Core.Models;

/// <summary>
/// Một dòng benchmark: preset (cỡ N) × solver × số đo thời gian / số phần tử / vòng lặp.
/// Dùng chung cho bảng & biểu đồ benchmark 4 cỡ N của Desktop.
/// </summary>
public sealed class BenchmarkRecord
{
    public required string PresetName { get; init; }

    public required int PointCountN { get; init; }

    public required string SolverName { get; init; }

    public required string Member { get; init; } // "TV1" hoặc "TV2"

    public required double ElapsedMs { get; init; }

    public required int ElementCount { get; init; }

    public required int Iterations { get; init; }

    public double ElementsPerMs => ElapsedMs > 0 ? ElementCount / ElapsedMs : 0.0;
}
