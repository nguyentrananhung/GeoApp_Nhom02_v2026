using System.Globalization;
using System.Text.Json;
using GeoApp.Core.Exceptions;
using GeoApp.Core.Models;
using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;

namespace GeoApp.Desktop.Components;

public partial class Workspace
{
    private static readonly (string Value, string Name)[] Layers =
    [
        ("all", "Tất cả"), ("points", "Chỉ điểm"), ("hull", "Bao lồi"),
        ("delaunay", "Delaunay"), ("dual", "Voronoi đối ngẫu"), ("halfplane", "Voronoi cắt nửa mặt phẳng")
    ];
    private static readonly string[] Stages =
        ["Bao lồi", "Tam giác Delaunay", "Voronoi đối ngẫu", "Voronoi cắt nửa mặt phẳng"];

    private readonly SimulationController _simulation = new();
    private readonly Dictionary<int, string> _stepErrors = [];
    private string[] _presetPaths = [];
    private string _preset = "";
    private string _mode = "all";
    private int _interval = 500;
    private CancellationTokenSource? _playback;
    private GeometryPlot? _plot;
    private string? _notice;
    private bool _benchmarkRunning;
    private IReadOnlyList<BenchmarkRecord> _records = [];
    private IReadOnlyList<string> _benchmarkErrors = [];
    private string _benchmarkStatus = "Chạy benchmark để đo thời gian trên các bộ dữ liệu có sẵn.";

    private string SimulationStatus => _notice ?? (_playback is not null
        ? "Đang mô phỏng…"
        : _simulation.CurrentStep == SimulationController.TotalSteps
            ? (_stepErrors.Count == 0 ? "Đã hoàn thành mô phỏng." : "Đã chạy hết các bước. Xem chi tiết trong tiến trình.")
            : _simulation.CurrentStep > 0 ? "Đang tạm dừng." : "Sẵn sàng mô phỏng.");

    protected override void OnInitialized()
    {
        var directory = Path.Combine(AppContext.BaseDirectory, "data", "Presets");
        _presetPaths = Directory.Exists(directory)
            ? Directory.GetFiles(directory, "*.json").Order(StringComparer.Ordinal).ToArray()
            : [];
        if (_presetPaths.Length > 0)
            LoadPreset(Path.GetFileNameWithoutExtension(_presetPaths[0]));
        else
            _notice = "Không tìm thấy bộ dữ liệu mô phỏng.";
    }

    private void ChangePreset(ChangeEventArgs args)
    {
        if (args.Value is string name)
            LoadPreset(name);
    }

    private void LoadPreset(string name)
    {
        var path = Array.Find(_presetPaths, path => Path.GetFileNameWithoutExtension(path) == name);
        if (path is null)
            return;

        Pause();
        try
        {
            _simulation.LoadPreset(path);
            _preset = name;
            _stepErrors.Clear();
            _notice = null;
        }
        catch (Exception ex) when (ex is GeometryException or IOException)
        {
            _notice = $"Không nạp được dữ liệu. {ex.Message}";
        }
    }

    private async Task TogglePlayback()
    {
        if (_playback is not null)
        {
            Pause();
            return;
        }

        if (_simulation.CurrentStep == SimulationController.TotalSteps)
            Reset();

        _notice = null;
        using var playback = new CancellationTokenSource();
        _playback = playback;
        try
        {
            while (_simulation.CurrentStep < SimulationController.TotalSteps)
            {
                await Task.Delay(_interval, playback.Token);
                playback.Token.ThrowIfCancellationRequested();
                Advance();
                if (_simulation.CurrentStep < SimulationController.TotalSteps)
                    StateHasChanged();
            }
        }
        catch (OperationCanceledException) when (playback.IsCancellationRequested)
        {
            // Playback was paused, reset or replaced by a new preset.
        }
        finally
        {
            if (_playback == playback)
                _playback = null;
        }
    }

    private void Pause()
    {
        var playback = _playback;
        _playback = null;
        playback?.Cancel();
    }

    private void Step()
    {
        Pause();
        if (_simulation.CurrentStep == SimulationController.TotalSteps)
            Reset();
        Advance();
    }

    private void Advance()
    {
        _notice = null;
        var step = _simulation.CurrentStep + 1;
        if (step > 2 && _simulation.Delaunay is null)
            _stepErrors[step] = "Cần kết quả Delaunay để tính ô Voronoi.";

        try
        {
            _simulation.Step();
        }
        catch (GeometryException)
        {
            _stepErrors[step] = "Không tìm được kết quả hình học cho tập điểm này.";
        }
    }

    private void Reset()
    {
        Pause();
        _simulation.Reset();
        _stepErrors.Clear();
        _notice = null;
    }

    private string StageResult(int step) => step switch
    {
        1 => $"{_simulation.Hull?.VertexCount ?? 0} đỉnh",
        2 => $"{_simulation.Delaunay?.Triangles.Count ?? 0} tam giác",
        3 => $"{_simulation.Voronoi1?.CellCount ?? 0} ô",
        _ => $"{_simulation.Voronoi2?.CellCount ?? 0} ô"
    };

    private async Task Benchmark()
    {
        _benchmarkRunning = true;
        _benchmarkStatus = "Đang đo thời gian chạy…";
        try
        {
            var (records, errors) = await Task.Run(() =>
            {
                var results = new List<BenchmarkRecord>();
                var failures = new List<string>();
                foreach (var path in _presetPaths)
                {
                    try
                    {
                        results.AddRange(SimulationController.RunBenchmark(path));
                    }
                    catch (Exception ex) when (ex is GeometryException or IOException)
                    {
                        failures.Add(PresetLabel(Path.GetFileNameWithoutExtension(path)));
                    }
                }

                return (results, failures);
            });
            _records = records;
            _benchmarkErrors = errors;
            _benchmarkStatus = $"Đã thu được {records.Count} kết quả từ {_presetPaths.Length - errors.Count}/{_presetPaths.Length} bộ dữ liệu.";
            if (errors.Count > 0)
                _benchmarkStatus += " Không thu được kết quả cho các bộ dữ liệu bên dưới.";
        }
        finally
        {
            _benchmarkRunning = false;
        }
    }

    private Task ExportCsv()
    {
        static string Quote(string value) => "\"" + value.Replace("\"", "\"\"") + "\"";
        var rows = _records.Select(record => string.Create(CultureInfo.InvariantCulture,
            $"{Quote(record.PresetName)},{record.PointCountN},{Quote(record.SolverName)},{Quote(record.Member)},{record.ElapsedMs:0.###},{record.ElementCount},{record.Iterations}"));
        return JS.InvokeVoidAsync("geoApp.exportText",
            "preset,N,solver,member,elapsed_ms,elements,iterations\r\n" + string.Join("\r\n", rows),
            "text/csv;charset=utf-8", "benchmark_summary.csv").AsTask();
    }

    private Task ExportJson() => JS.InvokeVoidAsync("geoApp.exportText",
        JsonSerializer.Serialize(_records, new JsonSerializerOptions { WriteIndented = true }),
        "application/json", "benchmark_summary.json").AsTask();

    private async Task ExportPng()
    {
        if (_plot is null)
            return;

        try
        {
            await JS.InvokeVoidAsync("geoApp.exportPlot", _plot.Element);
        }
        catch (JSException)
        {
            _notice = "Không tạo được ảnh PNG từ đồ thị hiện tại.";
        }
    }

    internal static string PresetLabel(string name) => name switch
    {
        "preset_01_uniform_50" => "Phân bố đều · 50 điểm",
        "preset_02_uniform_500" => "Phân bố đều · 500 điểm",
        "preset_03_clustered_200" => "Phân cụm · 200 điểm",
        "preset_04_circle_120" => "Đường tròn · 120 điểm",
        "preset_05_grid_100" => "Lưới · 100 điểm",
        "preset_06_collinear_30" => "Thẳng hàng · 30 điểm",
        _ => name
    };

    public void Dispose() => Pause();
}
