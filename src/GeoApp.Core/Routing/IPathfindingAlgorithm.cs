namespace GeoApp.Core.Routing;

public sealed class PathfindingResult
{
    public bool Found { get; init; }
    public string AlgorithmName { get; init; } = "";
    public RoutingCriterion Criterion { get; init; }
    public IReadOnlyList<string> NodeIds { get; init; } = [];
    public double TotalDistanceMeters { get; init; }
    public double EstimatedDurationSeconds { get; init; }
    public double TotalCost { get; init; }
    public int VisitedNodeCount { get; init; }
    public double ElapsedMs { get; init; }
}

public interface IPathfindingAlgorithm
{
    string Name { get; }

    PathfindingResult FindShortestPath(
        RoadGraph graph,
        string startNodeId,
        string goalNodeId,
        RoutingCriterion criterion);
}
