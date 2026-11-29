namespace GeoApp.Core.Models;

/// <summary>Schema cấu hình thí nghiệm chung, nạp từ data/configs/*.json (không hard-code).</summary>
public sealed class ExperimentConfig
{
    public string ExperimentName { get; set; } = "unnamed";
    public int RandomSeed { get; set; } = 20260409;
    public int PointCount { get; set; } = 100;
    public string Distribution { get; set; } = "uniform";
    public double ToleranceEps { get; set; } = 1e-9;
    public int MaxIterations { get; set; } = 10000;
    public string DataPath { get; set; } = "";
    public string ExportPath { get; set; } = "";
}
