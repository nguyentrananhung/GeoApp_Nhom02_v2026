using GeoApp.Core.Coordinates;
using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Hospitals;
using GeoApp.Core.Models;
using GeoApp.Core.Routing;
using GeoApp.Core.TV1.Solvers;
using GeoApp.Core.TV2.Solvers;
using GeoApp.IO;

namespace GeoApp.Desktop;

public sealed record HospitalVoronoiCellDto(
    string HospitalId,
    string HospitalName,
    GeographicCoordinate Site,
    IReadOnlyList<GeographicCoordinate> Polygon,
    bool ContainsUser);

public sealed record RankedHospitalResult(
    int Rank,
    HospitalMatchResult Match,
    double StraightLineDistanceMeters,
    double? RoadDistanceMeters,
    double? EstimatedDurationSeconds,
    bool IsNearestStraightLine,
    bool IsOptimalByRoad,
    IReadOnlyList<GeographicCoordinate> RouteCoordinates,
    double? DijkstraVisitedNodes,
    double? AStarVisitedNodes,
    double? DijkstraMs,
    double? AStarMs,
    bool IsOutsideRoadCoverage = false);

public sealed class HospitalSearchSummary
{
    public string CrsCode { get; init; } = "";
    public string RoadDataSource { get; init; } = "";
    public bool IsUsingFallbackGrid { get; init; }
    public bool HasReliableSpeedData { get; init; }
    public int TotalHospitalsEvaluated { get; init; }
    public int EligibleHospitalCount { get; init; }
    public int RoadCandidateCount { get; init; }
    public int OutsideRoadCoverageCount { get; init; }
    public HospitalMatchResult? NearestStraightLine { get; init; }
    public double NearestStraightLineDistanceMeters { get; init; }
    public RankedHospitalResult? OptimalByRoad { get; init; }
    public IReadOnlyList<RankedHospitalResult> TopHospitals { get; init; } = [];
    public IReadOnlyList<HospitalVoronoiCellDto> VoronoiCells { get; init; } = [];
    public IReadOnlyList<(GeographicCoordinate A, GeographicCoordinate B)> RoadEdgesSample { get; init; } = [];
    public int RoadNodeCount { get; init; }
    public int RoadEdgeCount { get; init; }
    public string? Notice { get; init; }
}

/// <summary>
/// Điều phối toàn bộ luồng Smart Hospital Finder:
/// Lọc chuyên khoa -> Chuyển đổi tọa độ UTM -> Voronoi (Euclid) -> RoadGraph -> Dijkstra & A* -> Top 3.
/// </summary>
public sealed class HospitalFinderService
{
    private readonly DelaunaySolver _delaunaySolver = new();
    private readonly VoronoiHalfPlaneSolver _voronoiSolver = new();
    private readonly DijkstraAlgorithm _dijkstra = new();
    private readonly AStarAlgorithm _aStar = new();
    private sealed record RoadCoverage(RoadGraph Graph, GeoBoundingBox Area);
    private RoadCoverage? _cachedRoads;

    public async Task<HospitalSearchSummary> SearchAsync(
        GeographicCoordinate userLocation,
        IReadOnlyList<Hospital> allHospitals,
        MedicalRequirementQuery query,
        RoutingCriterion criterion,
        string preferredAlgorithm, // "Dijkstra" | "A*"
        bool tryOverpassRoadNetwork,
        HttpClient httpClient,
        CancellationToken cancellationToken = default)
    {
        var converter = UtmCoordinateConverter.ForRegion(userLocation);
        Point2D userPlanar = converter.ToPoint2D(userLocation);

        // Bước 1 & 2: Lọc bệnh viện theo chuyên khoa, dịch vụ và cấp cứu
        var eligible = HospitalFilterService.Filter(allHospitals, query);
        if (eligible.Count == 0)
        {
            return new HospitalSearchSummary
            {
                CrsCode = converter.CrsCode,
                TotalHospitalsEvaluated = allHospitals.Count,
                EligibleHospitalCount = 0,
                Notice = "Không tìm thấy bệnh viện nào đáp ứng đầy đủ các tiêu chí bắt buộc. Hãy thử nới lỏng điều kiện lọc hoặc bật tùy chọn xem cơ sở chưa xác minh."
            };
        }

        // Tính khoảng cách đường chim bay (Euclid trên mặt phẳng UTM mét) cho mọi bệnh viện đủ điều kiện
        var withEuclid = eligible
            .Select(m => (Match: m, Planar: converter.ToPoint2D(m.Hospital.Coordinate), EuclidMeters: userPlanar.DistanceTo(converter.ToPoint2D(m.Hospital.Coordinate))))
            .OrderBy(x => x.EuclidMeters)
            .ToList();

        var nearestEuclid = withEuclid[0];

        // Bước 3: Voronoi trên tập bệnh viện đủ điều kiện (nếu >= 3 điểm không thẳng hàng)
        var voronoiCells = BuildVoronoiCells(withEuclid, userPlanar, converter);

        // Lấy danh sách ứng viên (tối đa 15 bệnh viện gần nhất theo Euclid, ưu tiên trong bán kính <= 25 km để bbox Overpass không quá rộng)
        var nearbyCandidates = withEuclid.Where(c => c.EuclidMeters <= 25_000).Take(15).ToList();
        var candidates = nearbyCandidates.Count >= 3 ? nearbyCandidates : withEuclid.Take(Math.Min(5, withEuclid.Count)).ToList();

        // Bước 4: Xây dựng hoặc tải Road Network Graph cho khu vực chứa người dùng + ứng viên
        var allCoords = candidates.Select(c => c.Match.Hospital.Coordinate).Append(userLocation).ToList();
        var roadArea = BuildBoundingBox(allCoords, padDegrees: 0.012);

        RoadGraph roadGraph;
        var coveredArea = roadArea;
        bool isFallbackGrid = false;
        string? notice = null;

        if (tryOverpassRoadNetwork)
        {
            var localHanoiBounds = new GeoBoundingBox(105.78, 20.99, 105.87, 21.06);
            string localHanoiPath = Path.Combine(AppContext.BaseDirectory, "data", "roads", "hanoi_roads.json");

            if (_cachedRoads is { } cached && cached.Graph.CrsCode == converter.CrsCode &&
                cached.Area.Contains(new GeographicCoordinate(roadArea.MinLongitude, roadArea.MinLatitude)) &&
                cached.Area.Contains(new GeographicCoordinate(roadArea.MaxLongitude, roadArea.MaxLatitude)))
            {
                (roadGraph, coveredArea) = cached;
            }
            else if (File.Exists(localHanoiPath) && allCoords.All(localHanoiBounds.Contains))
            {
                roadGraph = OsmRoadNetworkLoader.LoadFromOverpassJsonFile(
                    localHanoiPath,
                    converter,
                    "OpenStreetMap Hà Nội (Dữ liệu OSM cục bộ)");
                coveredArea = localHanoiBounds;
                _cachedRoads = new RoadCoverage(roadGraph, coveredArea);
            }
            else
            {
                var downloaded = await TryFetchOverpassWithFallbackAsync(
                    roadArea,
                    candidates,
                    userLocation,
                    converter,
                    httpClient,
                    cancellationToken);

                if (downloaded is not null)
                {
                    (roadGraph, coveredArea) = downloaded;
                    _cachedRoads = downloaded;
                }
                else
                {
                    roadGraph = OsmRoadNetworkLoader.BuildOfflineFallbackGrid(roadArea, allCoords, converter, gridDivisions: 30);
                    isFallbackGrid = true;
                    notice = "Không tải được dữ liệu đường thực từ Overpass API (mất mạng hoặc quá tải); tuyến đường đang vẽ trên lưới vuông dự phòng nên sẽ không trùng với đường thực tế.";
                }
            }
        }
        else
        {
            roadGraph = OsmRoadNetworkLoader.BuildOfflineFallbackGrid(roadArea, allCoords, converter, gridDivisions: 30);
            isFallbackGrid = true;
            notice = "Đang dùng lưới đường dự phòng ngoại tuyến (hãy bật 'Tải đường OSM thực' để bám theo đường giao thông thực tế).";
        }

        // Tạo bản sao đồ thị cho phiên tìm đường hiện tại để chèn nút chiếu vuông góc lên cạnh đường mà không làm bẩn cache
        var routingGraph = roadGraph.Clone();
        var mainComponent = routingGraph.NodeCount >= 20 ? routingGraph.GetLargestConnectedComponentNodes() : null;

        // Kết nối vị trí người dùng và từng bệnh viện ứng viên vào điểm gần nhất trên đoạn đường thực tế (thuộc thành phần liên thông chính)
        var (userNode, userSnapDist) = routingGraph.SnapToNearestEdgeAndInsertVirtualNode("__snap_user", userLocation, converter, mainComponent);

        var candidateNodes = new Dictionary<string, (HospitalMatchResult Match, double EuclidMeters, RoadNode? Node, double SnapDist)>();
        var targetNodeIds = new HashSet<string>(StringComparer.Ordinal);

        foreach (var cand in candidates)
        {
            var coordinate = cand.Match.Hospital.Coordinate;
            var (hNode, hSnapDist) = coveredArea.Contains(coordinate)
                ? routingGraph.SnapToNearestEdgeAndInsertVirtualNode(
                    $"__snap_h_{cand.Match.Hospital.Id}", coordinate, converter, mainComponent)
                : (null, double.PositiveInfinity);
            candidateNodes[cand.Match.Hospital.Id] = (cand.Match, cand.EuclidMeters, hNode, hSnapDist);
            if (hNode is not null)
                targetNodeIds.Add(hNode.Id);
        }

        // Bước 5: Chạy Dijkstra 1 lần đến tất cả các bệnh viện ứng viên + A* để so sánh hiệu suất
        var dijkstraPaths = userNode is not null
            ? _dijkstra.FindShortestPathsToTargets(routingGraph, userNode.Id, targetNodeIds, criterion)
            : new Dictionary<string, PathfindingResult>();

        var rankedList = new List<RankedHospitalResult>();
        foreach (var cand in candidates)
        {
            var info = candidateNodes[cand.Match.Hospital.Id];
            if (userNode is null || info.Node is null || !dijkstraPaths.TryGetValue(info.Node.Id, out var dijRes) || !dijRes.Found)
            {
                rankedList.Add(new RankedHospitalResult(
                    0,
                    info.Match,
                    info.EuclidMeters,
                    null,
                    null,
                    info.Match.Hospital.Id == nearestEuclid.Match.Hospital.Id,
                    false,
                    [],
                    null, null, null, null,
                    IsOutsideRoadCoverage: !coveredArea.Contains(info.Match.Hospital.Coordinate)));
                continue;
            }

            // Chạy thêm A* đến ứng viên này để so sánh hiệu suất và hỗ trợ chọn thuật toán hiển thị tuyến
            var aStarRes = _aStar.FindShortestPath(routingGraph, userNode.Id, info.Node.Id, criterion);
            var chosenPath = preferredAlgorithm == "A*" && aStarRes.Found ? aStarRes : dijRes;

            double snapTotalMeters = userSnapDist + info.SnapDist;
            double totalRoadMeters = chosenPath.TotalDistanceMeters + snapTotalMeters;
            double snapSeconds = snapTotalMeters / RoadGraph.DefaultSpeedMetersPerSecond(RoadType.Service);
            double totalSeconds = chosenPath.EstimatedDurationSeconds + snapSeconds;

            var coords = new List<GeographicCoordinate> { userLocation };
            foreach (var nid in chosenPath.NodeIds)
            {
                if (routingGraph.TryGetNode(nid, out var rn) && !AreSameCoordinate(coords[^1], rn.Coordinate))
                    coords.Add(rn.Coordinate);
            }
            if (!AreSameCoordinate(coords[^1], info.Match.Hospital.Coordinate))
                coords.Add(info.Match.Hospital.Coordinate);

            rankedList.Add(new RankedHospitalResult(
                0,
                info.Match,
                info.EuclidMeters,
                totalRoadMeters,
                totalSeconds,
                info.Match.Hospital.Id == nearestEuclid.Match.Hospital.Id,
                false,
                coords,
                dijRes.VisitedNodeCount,
                aStarRes.Found ? aStarRes.VisitedNodeCount : null,
                dijRes.ElapsedMs,
                aStarRes.Found ? aStarRes.ElapsedMs : null));
        }

        // Bước 6 & 7: Xếp hạng theo tiêu chí đã chọn (ưu tiên có đường đi, sau đó theo chi phí tuyến đường)
        var ordered = rankedList
            .OrderBy(r => r.RoadDistanceMeters is null ? 1 : 0)
            .ThenBy(r => criterion == RoutingCriterion.ShortestDistance
                ? (r.RoadDistanceMeters ?? double.MaxValue)
                : (r.EstimatedDurationSeconds ?? double.MaxValue))
            .ThenBy(r => r.StraightLineDistanceMeters)
            .Take(3)
            .Select((r, idx) => r with
            {
                Rank = idx + 1,
                IsOptimalByRoad = idx == 0 && r.RoadDistanceMeters is not null
            })
            .ToList();

        // Lấy mẫu cạnh đường để vẽ Road Network Layer (giới hạn 1500 cạnh để UI mượt)
        var edgeSample = new List<(GeographicCoordinate A, GeographicCoordinate B)>();
        foreach (var node in roadGraph.Nodes.Values)
        {
            foreach (var edge in roadGraph.GetOutgoingEdges(node.Id))
            {
                if (string.CompareOrdinal(edge.FromNodeId, edge.ToNodeId) < 0 &&
                    roadGraph.TryGetNode(edge.ToNodeId, out var toNode))
                {
                    edgeSample.Add((node.Coordinate, toNode.Coordinate));
                    if (edgeSample.Count >= 1500)
                        break;
                }
            }
            if (edgeSample.Count >= 1500)
                break;
        }

        return new HospitalSearchSummary
        {
            CrsCode = converter.CrsCode,
            RoadDataSource = roadGraph.DataSource,
            IsUsingFallbackGrid = isFallbackGrid,
            HasReliableSpeedData = roadGraph.HasReliableSpeedData,
            TotalHospitalsEvaluated = allHospitals.Count,
            EligibleHospitalCount = eligible.Count,
            RoadCandidateCount = candidates.Count,
            OutsideRoadCoverageCount = rankedList.Count(r => r.IsOutsideRoadCoverage),
            NearestStraightLine = nearestEuclid.Match,
            NearestStraightLineDistanceMeters = nearestEuclid.EuclidMeters,
            OptimalByRoad = ordered.FirstOrDefault(r => r.IsOptimalByRoad),
            TopHospitals = ordered,
            VoronoiCells = voronoiCells,
            RoadEdgesSample = edgeSample,
            RoadNodeCount = roadGraph.NodeCount,
            RoadEdgeCount = roadGraph.DirectedEdgeCount,
            Notice = notice
        };
    }

    private List<HospitalVoronoiCellDto> BuildVoronoiCells(
        List<(HospitalMatchResult Match, Point2D Planar, double EuclidMeters)> sites,
        Point2D userPlanar,
        ICoordinateConverter converter)
    {
        if (sites.Count < 3)
            return [];

        try
        {
            var planarSites = sites.Select(s => s.Planar).ToList();
            var config = new ExperimentConfig { ToleranceEps = 1e-6 };
            var triangulation = _delaunaySolver.Triangulate(planarSites, config);
            var voronoi = _voronoiSolver.BuildVoronoi(triangulation, config);

            var allPts = planarSites.Append(userPlanar).ToList();
            var box = BoundingBox.FromPoints(allPts);
            var clipBox = box.Expand(Math.Max(box.Diagonal * 0.25, 1000.0));

            // Xác định site gần nhất theo Euclid
            string nearestId = sites[0].Match.Hospital.Id;
            var result = new List<HospitalVoronoiCellDto>();

            foreach (var cell in voronoi.Cells)
            {
                var clipped = PolygonClipper.ClipToBox(cell.Vertices, clipBox, config.ToleranceEps);
                if (clipped.Count < 3)
                    continue;

                var owner = sites.FirstOrDefault(s => s.Planar.ApproxEquals(cell.Site, 0.1));
                if (owner.Match is null)
                    continue;

                result.Add(new HospitalVoronoiCellDto(
                    owner.Match.Hospital.Id,
                    owner.Match.Hospital.Name,
                    converter.ToGeographic(cell.Site),
                    clipped.Select(converter.ToGeographic).ToList(),
                    owner.Match.Hospital.Id == nearestId));
            }

            return result;
        }
        catch (GeometryException)
        {
            // Tập điểm thẳng hàng hoặc suy biến: bỏ qua Voronoi, vẫn giữ khoảng cách Euclid
            return [];
        }
    }

    private static GeoBoundingBox BuildBoundingBox(IReadOnlyList<GeographicCoordinate> coords, double padDegrees) =>
        new(
            Math.Clamp(coords.Min(c => c.Longitude) - padDegrees, -180, 180),
            Math.Clamp(coords.Min(c => c.Latitude) - padDegrees, -85, 85),
            Math.Clamp(coords.Max(c => c.Longitude) + padDegrees, -180, 180),
            Math.Clamp(coords.Max(c => c.Latitude) + padDegrees, -85, 85));

    private static bool AreSameCoordinate(GeographicCoordinate a, GeographicCoordinate b) =>
        Math.Abs(a.Longitude - b.Longitude) < 1e-7 && Math.Abs(a.Latitude - b.Latitude) < 1e-7;

    private static async Task<RoadCoverage?> TryFetchOverpassWithFallbackAsync(
        GeoBoundingBox fullArea,
        List<(HospitalMatchResult Match, Point2D Planar, double EuclidMeters)> candidates,
        GeographicCoordinate userLocation,
        ICoordinateConverter converter,
        HttpClient httpClient,
        CancellationToken cancellationToken)
    {
        try
        {
            var graph = await OsmRoadNetworkLoader.FetchFromOverpassAsync(fullArea, converter, httpClient, cancellationToken);
            if (graph.NodeCount >= 10 && graph.DirectedEdgeCount >= 10)
                return new RoadCoverage(graph, fullArea);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception)
        {
            // Nếu vùng rộng bị timeout/quá tải, thử lại với vùng hẹp quanh người dùng + 5 bệnh viện gần nhất
        }

        if (candidates.Count > 5)
        {
            try
            {
                var tightCoords = candidates.Take(5).Select(c => c.Match.Hospital.Coordinate).Append(userLocation).ToList();
                var tightArea = BuildBoundingBox(tightCoords, padDegrees: 0.008);
                var tightGraph = await OsmRoadNetworkLoader.FetchFromOverpassAsync(tightArea, converter, httpClient, cancellationToken);
                if (tightGraph.NodeCount >= 10 && tightGraph.DirectedEdgeCount >= 10)
                    return new RoadCoverage(tightGraph, tightArea);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception)
            {
                // Bỏ qua để fallback về lưới ngoại tuyến ở caller
            }
        }

        return null;
    }
}
