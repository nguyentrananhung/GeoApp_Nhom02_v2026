using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;

namespace GeoApp.Core.TV1.Solvers;

/// <summary>
/// TV1 — Convex Hull bằng Monotone Chain (Andrew) — O(n log n).
/// Ổn định hơn Graham Scan với dữ liệu collinear.
/// </summary>
public sealed class MonotoneChainSolver : ISolver
{
    public string Name => "MonotoneChain";

    public SolverResult Solve(IReadOnlyList<Point2D> points, ExperimentConfig config)
    {
        var hull = ComputeHull(points, config, out int iterations, out double elapsedMs);
        return new SolverResult
        {
            SolverName = Name,
            Geometry = hull.Vertices.Cast<object>().ToList(),
            ElapsedMs = elapsedMs,
            Iterations = iterations
        };
    }

    public ConvexHull ComputeHull(IReadOnlyList<Point2D> points, ExperimentConfig config,
        out int iterations, out double elapsedMs)
    {
        if (points.Count < 3)
            throw new EmptyPointSetException();

        var stopwatch = System.Diagnostics.Stopwatch.StartNew();
        iterations = points.Count * 2;
        var hull = ConvexHullCalculator.MonotoneChain(points, config.ToleranceEps);

        stopwatch.Stop();
        elapsedMs = stopwatch.Elapsed.TotalMilliseconds;
        return hull;
    }
}
