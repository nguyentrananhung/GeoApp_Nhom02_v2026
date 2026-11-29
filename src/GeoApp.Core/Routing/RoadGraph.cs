using GeoApp.Core.Coordinates;
using GeoApp.Core.Geometry;

namespace GeoApp.Core.Routing;

public enum RoadType
{
    Motorway,
    Trunk,
    Primary,
    Secondary,
    Tertiary,
    Residential,
    Service,
    Footway,
    Unclassified
}

public enum RoutingCriterion
{
    ShortestDistance,
    FastestRoute
}

public sealed record RoadNode(
    string Id,
    GeographicCoordinate Coordinate,
    Point2D PlanarMeters);

public sealed record RoadEdge(
    string Id,
    string FromNodeId,
    string ToNodeId,
    double DistanceMeters,
    double EstimatedTravelSeconds,
    RoadType RoadType,
    bool IsOneWay,
    bool AllowsMotorVehicle);

/// <summary>
/// Đồ thị mạng lưới giao thông G = (V, E) trên hệ tọa độ phẳng (mét).
/// Chỉ liên thông tại các nút giao thực sự (shared node IDs), tôn trọng đường một chiều và quyền lưu thông.
/// </summary>
public sealed class RoadGraph
{
    private readonly Dictionary<string, RoadNode> _nodes = new(StringComparer.Ordinal);
    private readonly Dictionary<string, List<RoadEdge>> _adjacency = new(StringComparer.Ordinal);

    public string CrsCode { get; }
    public string DataSource { get; }
    public bool HasReliableSpeedData { get; }
    public double MaxSpeedMetersPerSecond { get; private set; } = 1.0;

    public IReadOnlyDictionary<string, RoadNode> Nodes => _nodes;
    public int NodeCount => _nodes.Count;
    public int DirectedEdgeCount { get; private set; }

    public RoadGraph(string crsCode, string dataSource = "OpenStreetMap", bool hasReliableSpeedData = false)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(crsCode);
        CrsCode = crsCode;
        DataSource = dataSource;
        HasReliableSpeedData = hasReliableSpeedData;
    }

    public void AddNode(RoadNode node)
    {
        ArgumentNullException.ThrowIfNull(node);
        _nodes[node.Id] = node;
        if (!_adjacency.ContainsKey(node.Id))
            _adjacency[node.Id] = [];
    }

    public void AddEdge(RoadEdge edge)
    {
        ArgumentNullException.ThrowIfNull(edge);
        if (edge.DistanceMeters < 0 || edge.EstimatedTravelSeconds < 0)
            throw new ArgumentOutOfRangeException(nameof(edge), "Trọng số đoạn đường phải không âm.");

        if (!_nodes.ContainsKey(edge.FromNodeId) || !_nodes.ContainsKey(edge.ToNodeId))
            return;

        if (!edge.AllowsMotorVehicle)
            return;

        AddDirectedEdge(edge);
        if (!edge.IsOneWay)
        {
            AddDirectedEdge(edge with
            {
                Id = edge.Id + "_rev",
                FromNodeId = edge.ToNodeId,
                ToNodeId = edge.FromNodeId
            });
        }
    }

    private void AddDirectedEdge(RoadEdge edge)
    {
        _adjacency[edge.FromNodeId].Add(edge);
        DirectedEdgeCount++;

        if (edge.EstimatedTravelSeconds > 1e-6)
        {
            double speed = edge.DistanceMeters / edge.EstimatedTravelSeconds;
            if (speed > MaxSpeedMetersPerSecond)
                MaxSpeedMetersPerSecond = speed;
        }
    }

    public IReadOnlyList<RoadEdge> GetOutgoingEdges(string nodeId) =>
        _adjacency.TryGetValue(nodeId, out var list) ? list : [];

    public bool TryGetNode(string nodeId, out RoadNode node) =>
        _nodes.TryGetValue(nodeId, out node!);

    /// <summary>
    /// Kết nối một tọa độ địa lý (vị trí người dùng hoặc bệnh viện) vào nút giao thông gần nhất có cạnh đi/đến.
    /// </summary>
    public (RoadNode? Node, double SnapDistanceMeters) SnapToNearestNode(
        GeographicCoordinate coordinate,
        ICoordinateConverter converter)
    {
        if (_nodes.Count == 0)
            return (null, double.PositiveInfinity);

        Point2D target = converter.ToPoint2D(coordinate);
        RoadNode? best = null;
        double bestDistSq = double.PositiveInfinity;

        foreach (var node in _nodes.Values)
        {
            if (!_adjacency.TryGetValue(node.Id, out var edges) || edges.Count < 2)
                continue;

            double dSq = node.PlanarMeters.DistanceSquaredTo(target);
            if (dSq < bestDistSq)
            {
                bestDistSq = dSq;
                best = node;
            }
        }

        if (best is not null)
            return (best, Math.Sqrt(bestDistSq));

        foreach (var node in _nodes.Values)
        {
            if (!_adjacency.TryGetValue(node.Id, out var edges) || edges.Count == 0)
                continue;

            double dSq = node.PlanarMeters.DistanceSquaredTo(target);
            if (dSq < bestDistSq)
            {
                bestDistSq = dSq;
                best = node;
            }
        }

        return best is null ? (null, double.PositiveInfinity) : (best, Math.Sqrt(bestDistSq));
    }

    public static double DefaultSpeedMetersPerSecond(RoadType type) => type switch
    {
        RoadType.Motorway => 80.0 / 3.6,
        RoadType.Trunk => 60.0 / 3.6,
        RoadType.Primary => 50.0 / 3.6,
        RoadType.Secondary => 40.0 / 3.6,
        RoadType.Tertiary => 35.0 / 3.6,
        RoadType.Residential => 25.0 / 3.6,
        RoadType.Service => 20.0 / 3.6,
        RoadType.Unclassified => 25.0 / 3.6,
        _ => 15.0 / 3.6
    };
}
