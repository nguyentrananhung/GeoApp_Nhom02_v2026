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
    /// Tạo bản sao nông (shallow clone) của đồ thị để có thể chèn các nút ảo tạm thời cho từng phiên tìm đường
    /// mà không làm thay đổi đồ thị gốc đang được cache.
    /// </summary>
    public RoadGraph Clone()
    {
        var copy = new RoadGraph(CrsCode, DataSource, HasReliableSpeedData);
        foreach (var node in _nodes.Values)
        {
            copy.AddNode(node);
        }

        foreach (var kvp in _adjacency)
        {
            var list = copy._adjacency[kvp.Key];
            list.AddRange(kvp.Value);
            copy.DirectedEdgeCount += kvp.Value.Count;
        }

        copy.MaxSpeedMetersPerSecond = MaxSpeedMetersPerSecond;
        return copy;
    }

    /// <summary>
    /// Trả về tập các nút thuộc thành phần liên thông lớn nhất (coi cạnh như vô hướng để tránh bắt điểm vào ngõ cụt cô lập).
    /// </summary>
    public HashSet<string> GetLargestConnectedComponentNodes()
    {
        if (_nodes.Count == 0)
            return [];

        var undirected = new Dictionary<string, List<string>>(_nodes.Count, StringComparer.Ordinal);
        foreach (var id in _nodes.Keys)
            undirected[id] = [];

        foreach (var edgeList in _adjacency.Values)
        {
            foreach (var edge in edgeList)
            {
                if (!edge.AllowsMotorVehicle)
                    continue;
                if (undirected.TryGetValue(edge.FromNodeId, out var uList) && undirected.ContainsKey(edge.ToNodeId))
                    uList.Add(edge.ToNodeId);
                if (undirected.TryGetValue(edge.ToNodeId, out var vList) && undirected.ContainsKey(edge.FromNodeId))
                    vList.Add(edge.FromNodeId);
            }
        }

        var visited = new HashSet<string>(StringComparer.Ordinal);
        var bestComponent = new HashSet<string>(StringComparer.Ordinal);
        var queue = new Queue<string>();

        foreach (var startId in _nodes.Keys)
        {
            if (!visited.Add(startId))
                continue;

            var component = new HashSet<string>(StringComparer.Ordinal) { startId };
            queue.Enqueue(startId);

            while (queue.Count > 0)
            {
                string curr = queue.Dequeue();
                foreach (var next in undirected[curr])
                {
                    if (visited.Add(next))
                    {
                        component.Add(next);
                        queue.Enqueue(next);
                    }
                }
            }

            if (component.Count > bestComponent.Count)
                bestComponent = component;
        }

        return bestComponent;
    }

    /// <summary>
    /// Chiếu một tọa độ địa lý xuống đoạn đường (RoadEdge) gần nhất trên mặt phẳng UTM,
    /// chèn nút ảo tại hình chiếu vuông góc và tách cạnh để tránh đi vòng hoặc giật lùi về nút giao xa.
    /// </summary>
    public (RoadNode? Node, double SnapDistanceMeters) SnapToNearestEdgeAndInsertVirtualNode(
        string virtualNodeId,
        GeographicCoordinate coordinate,
        ICoordinateConverter converter,
        IReadOnlySet<string>? allowedNodeIds = null)
    {
        if (_nodes.Count == 0)
            return (null, double.PositiveInfinity);

        Point2D target = converter.ToPoint2D(coordinate);

        RoadEdge? bestEdge = null;
        RoadNode? bestU = null;
        RoadNode? bestV = null;
        double bestT = 0.0;
        double bestDistSq = double.PositiveInfinity;
        Point2D bestProj = default;

        foreach (var edgeList in _adjacency.Values)
        {
            foreach (var edge in edgeList)
            {
                if (!edge.AllowsMotorVehicle)
                    continue;

                if (allowedNodeIds is not null &&
                    (!allowedNodeIds.Contains(edge.FromNodeId) || !allowedNodeIds.Contains(edge.ToNodeId)))
                    continue;

                if (!_nodes.TryGetValue(edge.FromNodeId, out var uNode) ||
                    !_nodes.TryGetValue(edge.ToNodeId, out var vNode))
                    continue;

                var a = uNode.PlanarMeters;
                var b = vNode.PlanarMeters;
                double dx = b.X - a.X;
                double dy = b.Y - a.Y;
                double lenSq = dx * dx + dy * dy;

                double t = lenSq > 1e-9
                    ? Math.Clamp(((target.X - a.X) * dx + (target.Y - a.Y) * dy) / lenSq, 0.0, 1.0)
                    : 0.0;

                double px = a.X + t * dx;
                double py = a.Y + t * dy;
                double distSq = (target.X - px) * (target.X - px) + (target.Y - py) * (target.Y - py);

                if (distSq < bestDistSq)
                {
                    bestDistSq = distSq;
                    bestEdge = edge;
                    bestU = uNode;
                    bestV = vNode;
                    bestT = t;
                    bestProj = new Point2D(px, py);
                }
            }
        }

        if (bestEdge is null || bestU is null || bestV is null)
            return (null, double.PositiveInfinity);

        double snapDist = Math.Sqrt(bestDistSq);

        if (bestT <= 1e-4)
            return (bestU, bestU.PlanarMeters.DistanceTo(target));
        if (bestT >= 1.0 - 1e-4)
            return (bestV, bestV.PlanarMeters.DistanceTo(target));

        var projGeo = converter.ToGeographic(new ProjectedCoordinate(bestProj.X, bestProj.Y, converter.CrsCode));
        var virtualNode = new RoadNode(virtualNodeId, projGeo, bestProj);
        AddNode(virtualNode);

        // Tách tất cả các cạnh giữa bestU và bestV (cả hai chiều nếu có) qua virtualNode
        SplitDirectedEdges(bestU.Id, bestV.Id, virtualNode, bestT);
        SplitDirectedEdges(bestV.Id, bestU.Id, virtualNode, 1.0 - bestT);

        return (virtualNode, snapDist);
    }

    private void SplitDirectedEdges(string fromId, string toId, RoadNode virtualNode, double tFromTo)
    {
        if (!_adjacency.TryGetValue(fromId, out var edges))
            return;

        var matching = edges.Where(e => string.Equals(e.ToNodeId, toId, StringComparison.Ordinal)).ToList();
        if (matching.Count == 0)
            return;

        foreach (var e in matching)
        {
            edges.Remove(e);
            DirectedEdgeCount--;

            double d1 = e.DistanceMeters * tFromTo;
            double d2 = e.DistanceMeters * (1.0 - tFromTo);
            double s1 = e.EstimatedTravelSeconds * tFromTo;
            double s2 = e.EstimatedTravelSeconds * (1.0 - tFromTo);

            AddDirectedEdge(new RoadEdge($"{e.Id}_a_{virtualNode.Id}", fromId, virtualNode.Id, d1, s1, e.RoadType, IsOneWay: true, e.AllowsMotorVehicle));
            AddDirectedEdge(new RoadEdge($"{e.Id}_b_{virtualNode.Id}", virtualNode.Id, toId, d2, s2, e.RoadType, IsOneWay: true, e.AllowsMotorVehicle));
        }
    }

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
