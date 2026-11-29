using System.Diagnostics;

namespace GeoApp.Core.Routing;

/// <summary>
/// Thuật toán Dijkstra tìm đường đi ngắn nhất trên đồ thị trọng số không âm.
/// Hỗ trợ tìm đường đến 1 đích hoặc nhiều đích (dừng sớm khi đã xét xong các đích ứng viên).
/// </summary>
public sealed class DijkstraAlgorithm : IPathfindingAlgorithm
{
    public string Name => "Dijkstra";

    public PathfindingResult FindShortestPath(
        RoadGraph graph,
        string startNodeId,
        string goalNodeId,
        RoutingCriterion criterion)
    {
        var results = FindShortestPathsToTargets(
            graph,
            startNodeId,
            new HashSet<string>(StringComparer.Ordinal) { goalNodeId },
            criterion);

        return results.TryGetValue(goalNodeId, out var res)
            ? res
            : new PathfindingResult
            {
                Found = false,
                AlgorithmName = Name,
                Criterion = criterion
            };
    }

    public Dictionary<string, PathfindingResult> FindShortestPathsToTargets(
        RoadGraph graph,
        string startNodeId,
        IReadOnlySet<string> targetNodeIds,
        RoutingCriterion criterion)
    {
        ArgumentNullException.ThrowIfNull(graph);
        ArgumentNullException.ThrowIfNull(targetNodeIds);

        var sw = Stopwatch.StartNew();
        var output = new Dictionary<string, PathfindingResult>(StringComparer.Ordinal);

        if (!graph.TryGetNode(startNodeId, out _) || targetNodeIds.Count == 0)
            return output;

        var dist = new Dictionary<string, double>(StringComparer.Ordinal) { [startNodeId] = 0.0 };
        var distMeters = new Dictionary<string, double>(StringComparer.Ordinal) { [startNodeId] = 0.0 };
        var durSeconds = new Dictionary<string, double>(StringComparer.Ordinal) { [startNodeId] = 0.0 };
        var prev = new Dictionary<string, string>(StringComparer.Ordinal);
        var settled = new HashSet<string>(StringComparer.Ordinal);
        var remainingTargets = new HashSet<string>(targetNodeIds, StringComparer.Ordinal);

        var pq = new PriorityQueue<string, double>();
        pq.Enqueue(startNodeId, 0.0);

        while (pq.TryDequeue(out var u, out var currentCost))
        {
            if (!settled.Add(u))
                continue;

            if (remainingTargets.Remove(u))
            {
                output[u] = BuildResult(u, startNodeId, prev, distMeters[u], durSeconds[u], currentCost, settled.Count, sw.Elapsed.TotalMilliseconds, criterion);
                if (remainingTargets.Count == 0)
                    break;
            }

            foreach (var edge in graph.GetOutgoingEdges(u))
            {
                if (settled.Contains(edge.ToNodeId))
                    continue;

                double weight = criterion == RoutingCriterion.ShortestDistance
                    ? edge.DistanceMeters
                    : edge.EstimatedTravelSeconds;

                double altCost = currentCost + weight;
                if (!dist.TryGetValue(edge.ToNodeId, out double existingCost) || altCost < existingCost)
                {
                    dist[edge.ToNodeId] = altCost;
                    distMeters[edge.ToNodeId] = distMeters[u] + edge.DistanceMeters;
                    durSeconds[edge.ToNodeId] = durSeconds[u] + edge.EstimatedTravelSeconds;
                    prev[edge.ToNodeId] = u;
                    pq.Enqueue(edge.ToNodeId, altCost);
                }
            }
        }

        sw.Stop();
        return output;
    }

    private PathfindingResult BuildResult(
        string goalNodeId,
        string startNodeId,
        Dictionary<string, string> prev,
        double totalMeters,
        double totalSeconds,
        double totalCost,
        int visitedCount,
        double elapsedMs,
        RoutingCriterion criterion)
    {
        var path = new List<string>();
        string? curr = goalNodeId;
        while (curr is not null)
        {
            path.Add(curr);
            if (curr == startNodeId)
                break;
            curr = prev.GetValueOrDefault(curr);
        }
        path.Reverse();

        return new PathfindingResult
        {
            Found = path.Count > 0 && path[0] == startNodeId,
            AlgorithmName = Name,
            Criterion = criterion,
            NodeIds = path,
            TotalDistanceMeters = totalMeters,
            EstimatedDurationSeconds = totalSeconds,
            TotalCost = totalCost,
            VisitedNodeCount = visitedCount,
            ElapsedMs = elapsedMs
        };
    }
}
