using GeoApp.Core.Coordinates;
using GeoApp.Core.Hospitals;
using GeoApp.Core.Routing;
using GeoApp.IO;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;

namespace GeoApp.Desktop.Components;

public partial class HospitalFinder
{
    private const string MapElementId = "hospital-osm-map";

    private readonly HospitalFinderService _finderService = new();
    private readonly List<Hospital> _hospitals = [];
    private readonly HashSet<string> _selectedSpecialties = [];

    private DotNetObjectReference<HospitalFinder>? _dotNetRef;
    private bool _mapReady;
    private bool _isBusy;

    private double _userLon = 105.8342;
    private double _userLat = 21.0278;

    private string _serviceFilter = "";
    private bool _requireEmergency = true;
    private bool _includeUnverifiedEmergency = true;
    private SpecialtyFilterMode _filterMode = SpecialtyFilterMode.And;
    private RoutingCriterion _criterion = RoutingCriterion.ShortestDistance;
    private string _algorithm = "A*";
    private bool _useOverpassRoad = true;

    private bool _showHospitals = true;
    private bool _showVoronoi = true;
    private bool _showRoads = false;
    private bool _showRoutes = true;
    private bool _showAltRoutes = true;

    private HospitalSearchSummary? _summary;
    private string _statusMessage = "Chọn vị trí xuất phát và nhu cầu chuyên khoa, sau đó bấm Tìm bệnh viện tối ưu.";

    protected override void OnInitialized()
    {
        var path = Path.Combine(AppContext.BaseDirectory, "data", "hospitals", "vietnam_hospitals.json");
        _hospitals.AddRange(HospitalDataIO.LoadFromJsonFile(path));
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (!firstRender)
            return;

        try
        {
            _dotNetRef = DotNetObjectReference.Create(this);
            _mapReady = await JS.InvokeAsync<bool>("geoMap.init", MapElementId, _dotNetRef, _userLat, _userLon, 13);
            if (_mapReady)
                await RenderMapAsync();
            else
            {
                _statusMessage = "Không khởi tạo được bản đồ OpenStreetMap.";
                StateHasChanged();
            }
        }
        catch (JSException ex)
        {
            _statusMessage = $"Lỗi khởi tạo bản đồ: {ex.Message}";
            StateHasChanged();
        }
    }

    [JSInvokable]
    public async Task OnMapClicked(double longitude, double latitude)
    {
        _userLon = Math.Round(longitude, 6);
        _userLat = Math.Round(latitude, 6);
        _statusMessage = $"Đã cập nhật vị trí xuất phát: {_userLon:0.#####}, {_userLat:0.#####}.";
        await RenderMapAsync();
        StateHasChanged();
    }

    private async Task UseBrowserGeolocation()
    {
        try
        {
            var res = await JS.InvokeAsync<GeolocationDto>("geoHospitalMap.getCurrentLocation");
            if (res.Ok)
            {
                _userLon = Math.Round(res.Longitude, 6);
                _userLat = Math.Round(res.Latitude, 6);
                _statusMessage = $"Đã xác định vị trí hiện tại: {_userLon:0.#####}, {_userLat:0.#####}.";
                await RenderMapAsync();
                if (_mapReady)
                    await JS.InvokeVoidAsync("geoMap.fitBounds", MapElementId, _userLon - 0.02, _userLat - 0.02, _userLon + 0.02, _userLat + 0.02);
            }
            else
            {
                _statusMessage = $"Không lấy được vị trí trình duyệt ({res.Error}). Bạn có thể click lên bản đồ hoặc nhập tọa độ.";
            }
        }
        catch (JSException)
        {
            _statusMessage = "Trình duyệt từ chối hoặc không hỗ trợ Geolocation API.";
        }
    }

    private async Task FetchOsmHospitalsInViewport()
    {
        if (!_mapReady)
            return;

        _isBusy = true;
        _statusMessage = "Đang tải dữ liệu bệnh viện thực tế từ Overpass API (OpenStreetMap)…";
        try
        {
            var bounds = await JS.InvokeAsync<ViewportDto?>("geoMap.getViewportBounds", MapElementId);
            if (bounds is null)
                return;

            var area = new GeoBoundingBox(
                Math.Clamp(bounds.MinLongitude, -180, 180),
                Math.Clamp(bounds.MinLatitude, -85, 85),
                Math.Clamp(bounds.MaxLongitude, -180, 180),
                Math.Clamp(bounds.MaxLatitude, -85, 85));

            var fetched = await HospitalDataIO.FetchFromOverpassAsync(area, Http);
            int added = 0;
            foreach (var h in fetched)
            {
                if (!_hospitals.Any(existing =>
                    existing.Name.Equals(h.Name, StringComparison.OrdinalIgnoreCase) ||
                    (Math.Abs(existing.Coordinate.Longitude - h.Coordinate.Longitude) < 0.0005 &&
                     Math.Abs(existing.Coordinate.Latitude - h.Coordinate.Latitude) < 0.0005)))
                {
                    _hospitals.Add(h);
                    added++;
                }
            }

            _statusMessage = $"Đã tải {fetched.Count} cơ sở từ OSM (thêm mới {added} cơ sở, thông tin chuyên khoa mặc định 'Chưa xác minh').";
            await RenderMapAsync();
        }
        catch (Exception ex)
        {
            _statusMessage = $"Không tải được từ Overpass API: {ex.Message}";
        }
        finally
        {
            _isBusy = false;
        }
    }

    private async Task SearchHospitalsAsync()
    {
        _isBusy = true;
        _statusMessage = "Đang lọc bệnh viện, tính Voronoi và tìm đường đi ngắn nhất…";
        try
        {
            var userCoord = new GeographicCoordinate(_userLon, _userLat);
            var services = string.IsNullOrWhiteSpace(_serviceFilter)
                ? []
                : _serviceFilter.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

            var query = new MedicalRequirementQuery(
                _selectedSpecialties.ToList(),
                [],
                services,
                _requireEmergency,
                _filterMode,
                _includeUnverifiedEmergency);

            _summary = await _finderService.SearchAsync(
                userCoord,
                _hospitals,
                query,
                _criterion,
                _algorithm,
                _useOverpassRoad,
                Http);

            _statusMessage = _summary.EligibleHospitalCount == 0
                ? (_summary.Notice ?? "Không tìm thấy bệnh viện phù hợp.")
                : $"Tìm thấy {_summary.EligibleHospitalCount} bệnh viện phù hợp ({_summary.CrsCode}). Nguồn đường: {_summary.RoadDataSource}."
                  + (string.IsNullOrWhiteSpace(_summary.Notice) ? "" : $" {_summary.Notice}");

            await RenderMapAsync();
        }
        catch (Exception ex)
        {
            _statusMessage = $"Lỗi tìm kiếm: {ex.Message}";
        }
        finally
        {
            _isBusy = false;
        }
    }

    private async Task FocusHospitalRoute(RankedHospitalResult item)
    {
        if (!_mapReady || item.RouteCoordinates.Count < 2)
            return;

        double minLon = item.RouteCoordinates.Min(c => c.Longitude);
        double maxLon = item.RouteCoordinates.Max(c => c.Longitude);
        double minLat = item.RouteCoordinates.Min(c => c.Latitude);
        double maxLat = item.RouteCoordinates.Max(c => c.Latitude);
        await JS.InvokeVoidAsync("geoMap.fitBounds", MapElementId, minLon, minLat, maxLon, maxLat);
    }

    private void ToggleSpecialty(string id, ChangeEventArgs e)
    {
        if (e.Value is true)
            _selectedSpecialties.Add(id);
        else
            _selectedSpecialties.Remove(id);
    }

    private async Task ToggleLayer(string layer, ChangeEventArgs e)
    {
        bool enabled = e.Value is bool b && b;
        switch (layer)
        {
            case "hospitals": _showHospitals = enabled; break;
            case "voronoi": _showVoronoi = enabled; break;
            case "roads": _showRoads = enabled; break;
            case "routes": _showRoutes = enabled; break;
            case "altRoutes": _showAltRoutes = enabled; break;
        }
        await RenderMapAsync();
    }

    private async Task ClearSelection()
    {
        _selectedSpecialties.Clear();
        _serviceFilter = "";
        _summary = null;
        _statusMessage = "Đã xóa lựa chọn chuyên khoa và kết quả.";
        await RenderMapAsync();
    }

    private async Task ImportHospitalsCsv(InputFileChangeEventArgs e)
    {
        try
        {
            using var stream = e.File.OpenReadStream(5 * 1024 * 1024);
            using var reader = new StreamReader(stream);
            string csv = await reader.ReadToEndAsync();
            var imported = HospitalDataIO.ParseCsv(csv);
            _hospitals.AddRange(imported);
            _statusMessage = $"Đã nhập {imported.Count} bệnh viện từ CSV.";
            await RenderMapAsync();
        }
        catch (Exception ex)
        {
            _statusMessage = $"Lỗi nhập CSV: {ex.Message}";
        }
    }

    private async Task RenderMapAsync()
    {
        if (!_mapReady)
            return;

        var eligibleIds = _summary?.VoronoiCells.Select(v => v.HospitalId).ToHashSet() ?? [];
        var topIds = _summary?.TopHospitals.Select(t => t.Match.Hospital.Id).ToHashSet() ?? [];
        foreach (var id in topIds) eligibleIds.Add(id);

        var optimalId = _summary?.OptimalByRoad?.Match.Hospital.Id;
        var nearestId = _summary?.NearestStraightLine?.Hospital.Id;

        var payload = new
        {
            showHospitals = _showHospitals,
            showVoronoi = _showVoronoi,
            showRoads = _showRoads,
            showRoutes = _showRoutes,
            showAlternativeRoutes = _showAltRoutes,
            userLocation = new { longitude = _userLon, latitude = _userLat },
            hospitals = _hospitals.Select(h => new
            {
                h.Id,
                h.Name,
                h.Coordinate.Longitude,
                h.Coordinate.Latitude,
                h.DataSource,
                verificationLabel = MedicalSpecialtyCatalog.VerificationLabel(h.VerificationStatus),
                isEligible = eligibleIds.Contains(h.Id),
                isOptimalByRoad = h.Id == optimalId,
                isNearestStraightLine = h.Id == nearestId
            }),
            voronoiCells = _summary?.VoronoiCells.Select(v => new
            {
                v.HospitalName,
                v.ContainsUser,
                polygon = v.Polygon.Select(p => new { p.Longitude, p.Latitude })
            }),
            roadEdges = _summary?.RoadEdgesSample.Select(e => new
            {
                lon1 = e.A.Longitude,
                lat1 = e.A.Latitude,
                lon2 = e.B.Longitude,
                lat2 = e.B.Latitude
            }),
            routes = _summary?.TopHospitals
                .Where(t => t.RouteCoordinates.Count >= 2)
                .Select(t => new
                {
                    hospitalName = t.Match.Hospital.Name,
                    isOptimal = t.IsOptimalByRoad,
                    distanceMeters = t.RoadDistanceMeters ?? 0,
                    coordinates = t.RouteCoordinates.Select(c => new { c.Longitude, c.Latitude })
                })
        };

        await JS.InvokeVoidAsync("geoHospitalMap.render", MapElementId, payload);
    }

    private static string FormatDistance(double meters) =>
        meters >= 1000 ? $"{meters / 1000.0:0.2} km" : $"{meters:0} m";

    private static string FormatDuration(double? seconds)
    {
        if (seconds is null)
            return "—";
        int mins = Math.Max(1, (int)Math.Round(seconds.Value / 60.0));
        return $"~{mins} phút";
    }

    public async ValueTask DisposeAsync()
    {
        if (_mapReady)
        {
            try
            {
                await JS.InvokeVoidAsync("geoMap.destroy", MapElementId);
            }
            catch (JSDisconnectedException) { }
        }
        _dotNetRef?.Dispose();
    }

    private sealed record GeolocationDto(bool Ok, double Longitude, double Latitude, string? Error);
    private sealed record ViewportDto(double MinLongitude, double MinLatitude, double MaxLongitude, double MaxLatitude);
}
