using System.Net;
using System.Text.Json;
using GeoApp.Core.Coordinates;
using GeoApp.Core.Hospitals;
using GeoApp.Core.Routing;
using GeoApp.Desktop;

namespace GeoApp.Core.Tests;

public sealed class HospitalRoadCoverageTests
{
    [Fact]
    public async Task NarrowOverpassResult_ExcludesUncoveredHospitalsAndIsNotCachedAsFullArea()
    {
        const double longitude = 108.0;
        const double latitude = 21.0;
        var origin = new GeographicCoordinate(longitude, latitude);
        var hospitals = new[] { 0.005, 0.010, 0.015, 0.020, 0.025, 0.060 }
            .Select((offset, index) => new Hospital
            {
                Id = $"h{index}",
                Name = $"Hospital {index}",
                Coordinate = new GeographicCoordinate(longitude + offset, latitude)
            })
            .ToList();
        var roadNodes = Enumerable.Range(1, 11).Select(id => new
        {
            type = "node",
            id,
            lon = longitude + (id - 1) * 0.003,
            lat = latitude
        });
        var road = new { type = "way", id = 20, nodes = Enumerable.Range(1, 11), tags = new { highway = "primary" } };
        var narrowResponse = JsonSerializer.Serialize(new { elements = roadNodes.Cast<object>().Append(road) });
        using var handler = new OverpassHandler(narrowResponse);
        using var client = new HttpClient(handler);
        var service = new HospitalFinderService();
        var query = new MedicalRequirementQuery([], [], [], false);

        for (int search = 0; search < 2; search++)
        {
            var summary = await service.SearchAsync(origin, hospitals, query, RoutingCriterion.ShortestDistance,
                "Dijkstra", true, client);

            Assert.False(summary.IsUsingFallbackGrid);
            Assert.Equal(6, summary.RoadCandidateCount);
            Assert.Equal(1, summary.OutsideRoadCoverageCount);
            Assert.NotNull(summary.OptimalByRoad);
            Assert.DoesNotContain(summary.TopHospitals, row => row.Match.Hospital.Id == "h5");
        }

        Assert.Equal(4, handler.RequestCount);
    }

    private sealed class OverpassHandler(string narrowResponse) : HttpMessageHandler
    {
        public int RequestCount { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            RequestCount++;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(RequestCount % 2 == 0 ? narrowResponse : """{"elements":[]}""")
            });
        }
    }
}
