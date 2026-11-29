using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;

namespace GeoApp.IO;

public enum PointDistribution
{
    Uniform,
    Clustered,
    Circle,
    Grid,
    Collinear
}

/// <summary>
/// Sinh tập điểm mẫu với seed cố định (deterministic) — cùng seed cho kết quả trùng 100%.
/// </summary>
public sealed class PointGenerator : IPointSetSource
{
    private readonly ExperimentConfig _config;

    public PointGenerator(ExperimentConfig config) => _config = config;

    public IReadOnlyList<Point2D> Load() => Generate(_config.PointCount, _config.Distribution, _config.RandomSeed);

    public static List<Point2D> Generate(int count, string distribution, int seed)
    {
        if (count < 3)
            throw new InvalidInputException($"PointCount={count} < 3: không đủ điểm để tính hình học.");

        if (!Enum.TryParse<PointDistribution>(distribution, ignoreCase: true, out var dist))
            throw new InvalidInputException($"Distribution không hợp lệ: '{distribution}'.");

        return Generate(count, dist, seed);
    }

    public static List<Point2D> Generate(int count, PointDistribution dist, int seed)
    {
        var rng = new Random(seed);
        var points = new List<Point2D>(count);
        switch (dist)
        {
            case PointDistribution.Uniform:
                for (int i = 0; i < count; i++)
                    points.Add(new Point2D(rng.NextDouble() * 100.0, rng.NextDouble() * 100.0));
                break;

            case PointDistribution.Clustered:
                int clusters = Math.Max(2, count / 20);
                var centers = Enumerable.Range(0, clusters)
                    .Select(_ => (x: rng.NextDouble() * 100.0, y: rng.NextDouble() * 100.0))
                    .ToList();
                for (int i = 0; i < count; i++)
                {
                    var c = centers[i % clusters];
                    points.Add(new Point2D(c.x + rng.NextDouble() * 10.0, c.y + rng.NextDouble() * 10.0));
                }
                break;

            case PointDistribution.Circle:
                for (int i = 0; i < count; i++)
                {
                    double angle = 2.0 * Math.PI * i / count;
                    double radius = 50.0 + rng.NextDouble() * 2.0;
                    points.Add(new Point2D(50.0 + radius * Math.Cos(angle), 50.0 + radius * Math.Sin(angle)));
                }
                break;

            case PointDistribution.Grid:
                int side = (int)Math.Ceiling(Math.Sqrt(count));
                for (int i = 0; i < count; i++)
                    points.Add(new Point2D(10.0 * (i % side), 10.0 * (i / side)));
                break;

            case PointDistribution.Collinear:
                for (int i = 0; i < count; i++)
                    points.Add(new Point2D(i * 1.0, 2.0 * i + 1.0));
                break;
        }
        return points;
    }
}
