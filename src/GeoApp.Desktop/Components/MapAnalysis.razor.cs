using GeoApp.Core.Coordinates;
using GeoApp.Core.Exceptions;
using GeoApp.IO;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;

namespace GeoApp.Desktop.Components;

public partial class MapAnalysis
{
    private const string MapElementId = "osm-map-canvas";

    private readonly GeoSpatialAnalysisService _analysisService = new();
    private readonly List<GeoPointItem> _points = [];

    private DotNetObjectReference<MapAnalysis>? _dotNetRef;
    private bool _mapReady;

    private string _interactionMode = "add"; // add | area | pan
    private string _selectedCategory = GeoPointCategories.FireStation;
    private string _nextPointLabel = "";
    private string _siteFilter = "all";

    private GeoBoundingBox? _analysisArea;
    private GeographicCoordinate? _pendingAreaCorner;
    private GeoSpatialAnalysisResult? _result;

    private bool _showMarkers = true;
    private bool _showArea = true;
    private bool _showHull = true;
    private bool _showDelaunay = true;
    private bool _showVoronoi = true;

    private string _statusMessage = "Click lên bản đồ để thêm điểm hoặc nạp dữ liệu mẫu Hà Nội.";

    private bool CanRunAlgorithm => GetTargetSites().Count >= 3;

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (!firstRender)
            return;

        try
        {
            _dotNetRef = DotNetObjectReference.Create(this);
            _mapReady = await JS.InvokeAsync<bool>("geoMap.init", MapElementId, _dotNetRef, 21.0285, 105.8542, 13);
            if (_mapReady)
                await RenderMapAsync();
            else
            {
                _statusMessage = "Không khởi tạo được bản đồ OpenStreetMap (kiểm tra kết nối mạng tới Leaflet CDN).";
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
        try
        {
            var coord = new GeographicCoordinate(longitude, latitude);

            if (_interactionMode == "add")
            {
                var label = string.IsNullOrWhiteSpace(_nextPointLabel)
                    ? DefaultLabel(_selectedCategory, _points.Count + 1)
                    : _nextPointLabel.Trim();

                _points.Add(new GeoPointItem(
                    Guid.NewGuid().ToString("N")[..8],
                    coord,
                    _selectedCategory,
                    label));
                _nextPointLabel = "";
                _statusMessage = $"Đã thêm {label} ({longitude:0.####}, {latitude:0.####}).";
                await RenderMapAsync();
                StateHasChanged();
            }
            else if (_interactionMode == "area")
            {
                if (_pendingAreaCorner is null)
                {
                    _pendingAreaCorner = coord;
                    _statusMessage = "Đã chọn góc thứ nhất. Click tiếp góc đối diện để hoàn thành khu vực phân tích.";
                }
                else
                {
                    var c1 = _pendingAreaCorner.Value;
                    _pendingAreaCorner = null;

                    double minLon = Math.Min(c1.Longitude, coord.Longitude);
                    double maxLon = Math.Max(c1.Longitude, coord.Longitude);
                    double minLat = Math.Min(c1.Latitude, coord.Latitude);
                    double maxLat = Math.Max(c1.Latitude, coord.Latitude);

                    if (maxLon - minLon < 1e-5 || maxLat - minLat < 1e-5)
                    {
                        _statusMessage = "Khu vực quá nhỏ, vui lòng chọn lại 2 góc cách xa nhau hơn.";
                    }
                    else
                    {
                        _analysisArea = new GeoBoundingBox(minLon, minLat, maxLon, maxLat);
                        _statusMessage = "Đã thiết lập khu vực phân tích mới.";
                    }
                }

                await RenderMapAsync();
                StateHasChanged();
            }
        }
        catch (Exception ex) when (ex is ArgumentException or GeometryException)
        {
            _statusMessage = $"Tọa độ không hợp lệ: {ex.Message}";
            StateHasChanged();
        }
    }

    private void SetInteractionMode(string mode)
    {
        _interactionMode = mode;
        _pendingAreaCorner = null;
        _statusMessage = mode switch
        {
            "add" => "Chế độ thêm điểm: click lên bản đồ để đánh dấu vị trí.",
            "area" => "Chế độ chọn khu vực: click 2 góc đối diện trên bản đồ.",
            _ => "Chế độ chỉ xem: kéo để di chuyển hoặc cuộn để phóng to/thu nhỏ."
        };
    }

    private async Task SetAreaFromViewport()
    {
        if (!_mapReady)
            return;

        var bounds = await JS.InvokeAsync<ViewportBoundsDto?>("geoMap.getViewportBounds", MapElementId);
        if (bounds is null)
            return;

        _analysisArea = new GeoBoundingBox(
            Math.Clamp(bounds.MinLongitude, -180, 180),
            Math.Clamp(bounds.MinLatitude, -85, 85),
            Math.Clamp(bounds.MaxLongitude, -180, 180),
            Math.Clamp(bounds.MaxLatitude, -85, 85));
        _pendingAreaCorner = null;
        _statusMessage = "Đã lấy khung nhìn bản đồ hiện tại làm khu vực phân tích.";
        await RenderMapAsync();
    }

    private async Task LoadSampleHanoi()
    {
        _points.Clear();
        _points.AddRange(
        [
            new("fs1", new GeographicCoordinate(105.8522, 21.0288), GeoPointCategories.FireStation, "Trạm PCCC Hoàn Kiếm"),
            new("fs2", new GeographicCoordinate(105.8195, 21.0338), GeoPointCategories.FireStation, "Trạm PCCC Ba Đình"),
            new("fs3", new GeographicCoordinate(105.8342, 21.0085), GeoPointCategories.FireStation, "Trạm PCCC Đống Đa"),
            new("fs4", new GeographicCoordinate(105.7985, 21.0365), GeoPointCategories.FireStation, "Trạm PCCC Cầu Giấy"),
            new("fs5", new GeographicCoordinate(105.8625, 21.0032), GeoPointCategories.FireStation, "Trạm PCCC Hai Bà Trưng"),
            new("fs6", new GeographicCoordinate(105.8045, 20.9955), GeoPointCategories.FireStation, "Trạm PCCC Thanh Xuân"),
            new("pop1", new GeographicCoordinate(105.8410, 21.0215), GeoPointCategories.PopulationPoint, "KDC Văn Miếu"),
            new("pop2", new GeographicCoordinate(105.8120, 21.0180), GeoPointCategories.PopulationPoint, "KDC Giảng Võ"),
            new("pop3", new GeographicCoordinate(105.8550, 21.0150), GeoPointCategories.PopulationPoint, "KDC Trần Hưng Đạo")
        ]);

        _analysisArea = new GeoBoundingBox(105.785, 20.985, 105.875, 21.050);
        _result = null;
        _statusMessage = "Đã nạp 9 điểm mẫu tại Hà Nội (6 trạm cứu hỏa, 3 khu dân cư).";
        await RenderMapAsync();
        if (_mapReady)
            await JS.InvokeVoidAsync("geoMap.fitBounds", MapElementId, 105.785, 20.985, 105.875, 21.050);
    }

    private async Task RunAll() => await RunAnalysis(() => _analysisService.RunAll(GetTargetSites(), _analysisArea));
    private async Task RunHull() => await RunAnalysis(() => _analysisService.RunConvexHull(GetTargetSites(), _analysisArea));
    private async Task RunDelaunay() => await RunAnalysis(() => _analysisService.RunDelaunay(GetTargetSites(), _analysisArea));
    private async Task RunVoronoi() => await RunAnalysis(() => _analysisService.RunVoronoi(GetTargetSites(), _analysisArea));

    private async Task RunAnalysis(Func<GeoSpatialAnalysisResult> action)
    {
        try
        {
            _result = action();
            _statusMessage = string.IsNullOrWhiteSpace(_result.WarningMessage)
                ? $"Hoàn tất phân tích trên hệ {_result.CrsCode} ({_result.ElapsedMs:0.2} ms)."
                : $"{_result.WarningMessage} Đã tính trên hệ {_result.CrsCode} ({_result.ElapsedMs:0.2} ms).";
        }
        catch (GeometryException ex)
        {
            _statusMessage = $"Không thể chạy thuật toán: {ex.Message}";
        }
        catch (ArgumentException ex)
        {
            _statusMessage = $"Dữ liệu không hợp lệ: {ex.Message}";
        }

        await RenderMapAsync();
    }

    private async Task ClearResults()
    {
        _result = null;
        _statusMessage = "Đã xóa kết quả hình học.";
        await RenderMapAsync();
    }

    private async Task ClearArea()
    {
        _analysisArea = null;
        _pendingAreaCorner = null;
        _statusMessage = "Đã xóa khu vực phân tích.";
        await RenderMapAsync();
    }

    private async Task ClearAllPoints()
    {
        _points.Clear();
        _result = null;
        _statusMessage = "Đã xóa toàn bộ điểm.";
        await RenderMapAsync();
    }

    private async Task RemovePoint(string id)
    {
        _points.RemoveAll(p => p.Id == id);
        await RenderMapAsync();
    }

    private async Task RenamePoint(string id, string? newLabel)
    {
        int idx = _points.FindIndex(p => p.Id == id);
        if (idx < 0 || newLabel is null)
            return;

        _points[idx] = _points[idx] with { Label = newLabel.Trim() };
        await RenderMapAsync();
    }

    private async Task CycleCategory(string id)
    {
        int idx = _points.FindIndex(p => p.Id == id);
        if (idx < 0)
            return;

        var next = _points[idx].Category switch
        {
            GeoPointCategories.FireStation => GeoPointCategories.PopulationPoint,
            GeoPointCategories.PopulationPoint => GeoPointCategories.Custom,
            _ => GeoPointCategories.FireStation
        };
        _points[idx] = _points[idx] with { Category = next };
        await RenderMapAsync();
    }

    private async Task ToggleLayer(string layer, ChangeEventArgs e)
    {
        bool enabled = e.Value is bool b && b;
        switch (layer)
        {
            case "markers": _showMarkers = enabled; break;
            case "area": _showArea = enabled; break;
            case "hull": _showHull = enabled; break;
            case "delaunay": _showDelaunay = enabled; break;
            case "voronoi": _showVoronoi = enabled; break;
        }
        await RenderMapAsync();
    }

    private async Task ImportFile(InputFileChangeEventArgs e)
    {
        try
        {
            var file = e.File;
            using var stream = file.OpenReadStream(maxAllowedSize: 5 * 1024 * 1024);
            using var reader = new StreamReader(stream);
            string content = await reader.ReadToEndAsync();

            if (file.Name.EndsWith(".csv", StringComparison.OrdinalIgnoreCase))
            {
                var imported = GeoDataIO.ParseCsv(content);
                _points.Clear();
                _points.AddRange(imported);
                _result = null;
                _statusMessage = $"Đã nhập {imported.Count} điểm từ CSV.";
            }
            else
            {
                var (imported, area) = GeoDataIO.ParseGeoJson(content);
                _points.Clear();
                _points.AddRange(imported);
                if (area is not null)
                    _analysisArea = area;
                _result = null;
                _statusMessage = $"Đã nhập {imported.Count} điểm từ GeoJSON.";
            }

            if (_points.Count > 0 && _mapReady)
            {
                double minLon = _points.Min(p => p.Coordinate.Longitude);
                double maxLon = _points.Max(p => p.Coordinate.Longitude);
                double minLat = _points.Min(p => p.Coordinate.Latitude);
                double maxLat = _points.Max(p => p.Coordinate.Latitude);
                await JS.InvokeVoidAsync("geoMap.fitBounds", MapElementId, minLon, minLat, maxLon, maxLat);
            }

            await RenderMapAsync();
        }
        catch (Exception ex)
        {
            _statusMessage = $"Lỗi đọc file: {ex.Message}";
        }
    }

    private Task ExportGeoJson()
    {
        var voronoi = _result?.VoronoiCells?
            .Select(c => (c.Site, c.Polygon, c.AreaSquareMeters))
            .ToList();

        string json = GeoDataIO.ExportGeoJson(
            _points,
            _analysisArea,
            _result?.HullVertices,
            _result?.DelaunayEdges,
            voronoi);

        return JS.InvokeVoidAsync("geoApp.exportText", json, "application/geo+json", "geoapp_map_analysis.geojson").AsTask();
    }

    private Task ExportCsv()
    {
        string csv = GeoDataIO.ExportCsv(_points);
        return JS.InvokeVoidAsync("geoApp.exportText", csv, "text/csv;charset=utf-8", "geoapp_map_points.csv").AsTask();
    }

    private List<GeoPointItem> GetTargetSites() =>
        _siteFilter == "all"
            ? _points.ToList()
            : _points.Where(p => p.Category == _siteFilter).ToList();

    private async Task RenderMapAsync()
    {
        if (!_mapReady)
            return;

        var payload = new
        {
            showMarkers = _showMarkers,
            showArea = _showArea,
            showHull = _showHull,
            showDelaunay = _showDelaunay,
            showVoronoi = _showVoronoi,
            area = _analysisArea is { } a
                ? new { a.MinLongitude, a.MinLatitude, a.MaxLongitude, a.MaxLatitude }
                : null,
            pendingCorner = _pendingAreaCorner is { } c
                ? new { c.Longitude, c.Latitude }
                : null,
            points = _points.Select(p => new
            {
                p.Id,
                p.Coordinate.Longitude,
                p.Coordinate.Latitude,
                p.Category,
                p.Label
            }),
            hull = _result?.HullVertices?.Select(v => new { v.Longitude, v.Latitude }),
            delaunayEdges = _result?.DelaunayEdges?.Select(e => new
            {
                lon1 = e.A.Longitude,
                lat1 = e.A.Latitude,
                lon2 = e.B.Longitude,
                lat2 = e.B.Latitude
            }),
            voronoiCells = _result?.VoronoiCells?.Select(cell => new
            {
                cell.AreaSquareMeters,
                polygon = cell.Polygon.Select(v => new { v.Longitude, v.Latitude })
            })
        };

        await JS.InvokeVoidAsync("geoMap.render", MapElementId, payload);
    }

    private static string DefaultLabel(string category, int index) => category switch
    {
        GeoPointCategories.FireStation => $"Trạm cứu hỏa #{index}",
        GeoPointCategories.PopulationPoint => $"Khu dân cư #{index}",
        _ => $"Điểm #{index}"
    };

    private static string DotClass(string category) => category switch
    {
        GeoPointCategories.FireStation => "fire",
        GeoPointCategories.PopulationPoint => "pop",
        _ => "custom"
    };

    public async ValueTask DisposeAsync()
    {
        if (_mapReady)
        {
            try
            {
                await JS.InvokeVoidAsync("geoMap.destroy", MapElementId);
            }
            catch (JSDisconnectedException)
            {
                // Ignore during circuit disconnect
            }
        }
        _dotNetRef?.Dispose();
    }

    private sealed record ViewportBoundsDto(
        double MinLongitude,
        double MinLatitude,
        double MaxLongitude,
        double MaxLatitude);
}
