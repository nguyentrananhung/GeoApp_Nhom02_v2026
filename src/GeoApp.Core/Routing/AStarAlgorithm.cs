using System.Diagnostics;

namespace GeoApp.Core.Routing;

/// <summary>
/// Thuật toán A* sử dụng heuristic khoảng cách Euclid trên mặt phẳng UTM (admissible, không vượt quá chi phí thực).
/// </summary>
public sealed class AStarAlgorithm : IPathfindingAlgorithm
{
    public string Name => "A*";

    public PathfindingResult FindShortestPath(
        RoadGraph graph,
        string startNodeId,
        string goalNodeId,
        RoutingCriterion criterion)
    {
        ArgumentNullException.ThrowIfNull(graph);

        var sw = Stopwatch.StartNew();
        if (!graph.TryGetNode(startNodeId, out var startNode) || !graph.TryGetNode(goalNodeId, out var goalNode))
        {
            return new PathfindingResult { Found = false, AlgorithmName = Name, Criterion = criterion };
        }

        var gCost = new Dictionary<string, double>(StringComparer.Ordinal) { [startNodeId] = 0.0 };
        var distMeters = new Dictionary<string, double>(StringComparer.Ordinal) { [startNodeId] = 0.0 };
        var durSeconds = new Dictionary<string, double>(StringComparer.Ordinal) { [startNodeId] = 0.0 };
        var prev = new Dictionary<string, string>(StringComparer.Ordinal);
        var closed = new HashSet<string>(StringComparer.Ordinal);

        var pq = new PriorityQueue<string, double>();
        pq.Enqueue(startNodeId, Heuristic(startNode, goalNode, graph.MaxSpeedMetersPerSecond, criterion));

        while (pq.TryDequeue(out var u, out _))
        {
            if (u == goalNodeId)
            {
                sw.Stop();
                var path = ReconstructPath(startNodeId, goalNodeId, prev);
                return new PathfindingResult
                {
                    Found = true,
                    AlgorithmName = Name,
                    Criterion = criterion,
                    NodeIds = path,
                    TotalDistanceMeters = distMeters[goalNodeId],
                    EstimatedDurationSeconds = durSeconds[goalNodeId],
                    TotalCost = gCost[goalNodeId],
                    VisitedNodeCount = closed.Count + 1,
                    ElapsedMs = sw.Elapsed.TotalMilliseconds
                };
            }

            if (!closed.Add(u))
                continue;

            double currentG = gCost[u];
            foreach (var edge in graph.GetOutgoingEdges(u))
            {
                if (closed.Contains(edge.ToNodeId))
                    continue;

                double weight = criterion == RoutingCriterion.ShortestDistance
                    ? edge.DistanceMeters
                    : edge.EstimatedTravelSeconds;

                double tentativeG = currentG + weight;
                if (!gCost.TryGetValue(edge.ToNodeId, out double existingG) || tentativeG < existingG)
                {
                    gCost[edge.ToNodeId] = tentativeG;
                    distMeters[edge.ToNodeId] = distMeters[u] + edge.DistanceMeters;
                    durSeconds[edge.ToNodeId] = durSeconds[u] + edge.EstimatedTravelSeconds;
                    prev[edge.ToNodeId] = u;

                    if (graph.TryGetNode(edge.ToNodeId, out var nextNode))
                    {
                        double f = tentativeG + Heuristic(nextNode, goalNode, graph.MaxSpeedMetersPerSecond, criterion);
                        pq.Enqueue(edge.ToNodeId, f);
                    }
                }
            }
        }

        sw.Stop();
        return new PathfindingResult
        {
            Found = false,
            AlgorithmName = Name,
            Criterion = criterion,
            VisitedNodeCount = closed.Count,
            ElapsedMs = sw.Elapsed.TotalMilliseconds
        };
    }

    private static double Heuristic(RoadNode from, RoadNode to, double maxSpeedMps, RoutingCriterion criterion)
    {
        double euclidMeters = from.PlanarMeters.DistanceTo(to.PlanarMeters);
        if (criterion == RoutingCriterion.ShortestDistance)
            return euclidMeters;

        return maxSpeedMps > 1e-6 ? euclidMeters / maxSpeedMps : 0.0;
    }

    private static List<string> ReconstructPath(string startNodeId, string goalNodeId, Dictionary<string, string> prev)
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
        return path;
    }
}
