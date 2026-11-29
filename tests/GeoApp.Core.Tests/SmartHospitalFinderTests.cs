using GeoApp.Core.Coordinates;
using GeoApp.Core.Hospitals;
using GeoApp.Core.Routing;

namespace GeoApp.Core.Tests;

public sealed class SmartHospitalFinderTests
{
    [Fact]
    public void HospitalFilter_DistinguishesSpecialtyFromEmergencyAndVerification()
    {
        var hospWithSpecialtyNoEmergency = new Hospital
        {
            Id = "h1",
            Name = "BV Chuyên khoa Mắt",
            Coordinate = new GeographicCoordinate(105.84, 21.02),
            EmergencyCapability = new EmergencyCapability(false, false, VerificationStatus.Verified),
            Specialties = [new HospitalSpecialty("cardiology", true, false, VerificationStatus.Verified)]
        };

        var hospVerifiedEmergency = new Hospital
        {
            Id = "h2",
            Name = "BV Tim Hà Nội",
            Coordinate = new GeographicCoordinate(105.85, 21.02),
            EmergencyCapability = new EmergencyCapability(true, true, VerificationStatus.Verified),
            Specialties = [new HospitalSpecialty("cardiology", true, true, VerificationStatus.Verified)]
        };

        var query = new MedicalRequirementQuery(
            RequiredSpecialtyIds: ["cardiology"],
            PreferredSpecialtyIds: ["stroke"], // không bắt buộc
            RequiredServiceNames: [],
            RequireEmergencyCapability: true,
            FilterMode: SpecialtyFilterMode.And);

        var eligible = HospitalFilterService.Filter([hospWithSpecialtyNoEmergency, hospVerifiedEmergency], query);

        Assert.Single(eligible);
        Assert.Equal("h2", eligible[0].Hospital.Id);
    }

    [Fact]
    public void HospitalFilter_AndVsOrMode_WorksCorrectly()
    {
        var h1 = new Hospital
        {
            Id = "h1",
            Name = "BV A",
            Coordinate = new GeographicCoordinate(105.84, 21.02),
            Specialties = [new HospitalSpecialty("cardiology", true, true, VerificationStatus.Verified)]
        };

        var andQuery = new MedicalRequirementQuery(["cardiology", "stroke"], [], [], false, SpecialtyFilterMode.And);
        var orQuery = new MedicalRequirementQuery(["cardiology", "stroke"], [], [], false, SpecialtyFilterMode.Or);

        Assert.Empty(HospitalFilterService.Filter([h1], andQuery));
        Assert.Single(HospitalFilterService.Filter([h1], orQuery));
    }

    [Fact]
    public void RoadGraph_RespectsOneWayAndDoesNotConnectCrossingEdgesWithoutSharedNode()
    {
        var converter = UtmCoordinateConverter.ForRegion(new GeographicCoordinate(105.85, 21.02));
        var graph = new RoadGraph(converter.CrsCode);

        var a = new GeographicCoordinate(105.840, 21.020);
        var b = new GeographicCoordinate(105.842, 21.022);
        var c = new GeographicCoordinate(105.840, 21.022);
        var d = new GeographicCoordinate(105.842, 21.020);

        graph.AddNode(new RoadNode("A", a, converter.ToPoint2D(a)));
        graph.AddNode(new RoadNode("B", b, converter.ToPoint2D(b)));
        graph.AddNode(new RoadNode("C", c, converter.ToPoint2D(c)));
        graph.AddNode(new RoadNode("D", d, converter.ToPoint2D(d)));

        // A -> B (one-way) và C <-> D cắt chéo nhau nhưng không có nút giao chung
        graph.AddEdge(new RoadEdge("e1", "A", "B", 300, 30, RoadType.Primary, IsOneWay: true, AllowsMotorVehicle: true));
        graph.AddEdge(new RoadEdge("e2", "C", "D", 300, 30, RoadType.Primary, IsOneWay: false, AllowsMotorVehicle: true));

        var dijkstra = new DijkstraAlgorithm();
        Assert.True(dijkstra.FindShortestPath(graph, "A", "B", RoutingCriterion.ShortestDistance).Found);
        Assert.False(dijkstra.FindShortestPath(graph, "B", "A", RoutingCriterion.ShortestDistance).Found);
        Assert.False(dijkstra.FindShortestPath(graph, "A", "D", RoutingCriterion.ShortestDistance).Found);
    }

    [Fact]
    public void DijkstraAndAStar_FindSameOptimalPath_EuclidNearestMayNotBeRoadOptimal()
    {
        var converter = UtmCoordinateConverter.ForRegion(new GeographicCoordinate(105.85, 21.02));
        var graph = new RoadGraph(converter.CrsCode);

        // User tại U; H1 rất gần theo Euclid nhưng đường vòng dài (1200m); H2 xa hơn theo Euclid (500m) nhưng đường thẳng (500m)
        var u = new GeographicCoordinate(105.840, 21.020);
        var h1 = new GeographicCoordinate(105.841, 21.020); // ~104m Euclid
        var h2 = new GeographicCoordinate(105.845, 21.020); // ~520m Euclid
        var detour = new GeographicCoordinate(105.840, 21.026);

        graph.AddNode(new RoadNode("U", u, converter.ToPoint2D(u)));
        graph.AddNode(new RoadNode("H1", h1, converter.ToPoint2D(h1)));
        graph.AddNode(new RoadNode("H2", h2, converter.ToPoint2D(h2)));
        graph.AddNode(new RoadNode("D", detour, converter.ToPoint2D(detour)));

        graph.AddEdge(new RoadEdge("u_h2", "U", "H2", 520, 45, RoadType.Primary, false, true));
        graph.AddEdge(new RoadEdge("u_d", "U", "D", 650, 70, RoadType.Residential, false, true));
        graph.AddEdge(new RoadEdge("d_h1", "D", "H1", 650, 70, RoadType.Residential, false, true));

        var dijkstra = new DijkstraAlgorithm();
        var aStar = new AStarAlgorithm();

        var dijH1 = dijkstra.FindShortestPath(graph, "U", "H1", RoutingCriterion.ShortestDistance);
        var dijH2 = dijkstra.FindShortestPath(graph, "U", "H2", RoutingCriterion.ShortestDistance);
        var aStarH2 = aStar.FindShortestPath(graph, "U", "H2", RoutingCriterion.ShortestDistance);

        Assert.True(dijH1.Found && dijH2.Found && aStarH2.Found);
        Assert.True(dijH2.TotalDistanceMeters < dijH1.TotalDistanceMeters);
        Assert.Equal(dijH2.TotalDistanceMeters, aStarH2.TotalDistanceMeters, 6);
        Assert.True(aStarH2.VisitedNodeCount <= dijH2.VisitedNodeCount);
    }

    [Fact]
    public void SnapToNearestEdgeAndInsertVirtualNode_ProjectsOntoRoadSegmentWithoutBacktracking()
    {
        var converter = UtmCoordinateConverter.ForRegion(new GeographicCoordinate(105.84, 21.02));
        var graph = new RoadGraph(converter.CrsCode);

        // Một đoạn đường thẳng dài từ Tây sang Đông (A -> B)
        var a = new GeographicCoordinate(105.835, 21.020);
        var b = new GeographicCoordinate(105.845, 21.020);
        graph.AddNode(new RoadNode("A", a, converter.ToPoint2D(a)));
        graph.AddNode(new RoadNode("B", b, converter.ToPoint2D(b)));
        double distAb = converter.ToPoint2D(a).DistanceTo(converter.ToPoint2D(b));
        graph.AddEdge(new RoadEdge("road_ab", "A", "B", distAb, distAb / 10.0, RoadType.Primary, IsOneWay: false, AllowsMotorVehicle: true));

        // Người dùng và bệnh viện nằm lệch nhẹ về phía Bắc của đoạn đường ở giữa A và B
        var user = new GeographicCoordinate(105.838, 21.0203);
        var hospital = new GeographicCoordinate(105.842, 21.0203);

        var (uNode, _) = graph.SnapToNearestEdgeAndInsertVirtualNode("snap_u", user, converter);
        var (hNode, _) = graph.SnapToNearestEdgeAndInsertVirtualNode("snap_h", hospital, converter);

        Assert.NotNull(uNode);
        Assert.NotNull(hNode);

        var dijkstra = new DijkstraAlgorithm();
        var path = dijkstra.FindShortestPath(graph, uNode!.Id, hNode!.Id, RoutingCriterion.ShortestDistance);

        Assert.True(path.Found);
        // Đường đi phải đi thẳng từ snap_u -> snap_h trên đoạn AB, không vòng qua A hoặc B
        Assert.Equal(["snap_u", "snap_h"], path.NodeIds);
        double expectedDist = converter.ToPoint2D(uNode.Coordinate).DistanceTo(converter.ToPoint2D(hNode.Coordinate));
        Assert.InRange(path.TotalDistanceMeters, expectedDist - 1.0, expectedDist + 1.0);
    }
}
