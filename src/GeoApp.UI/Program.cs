using System.Globalization;
using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;
using GeoApp.Core.Runner;
using GeoApp.Core.TV1.Solvers;
using GeoApp.Core.TV2.Solvers;
using GeoApp.IO;

namespace GeoApp.UI;

internal static class Program
{
    private static ExperimentConfig _config = new();
    private static IReadOnlyList<Point2D> _points = [];

    // TV1: 2 Convex Hull + Delaunay (xuất DTO)
    private static readonly List<ISolver> _tv1Solvers = new()
    {
        new GrahamScanSolver(),
        new MonotoneChainSolver(),
        new DelaunaySolver()
    };
    private static readonly ITriangulationSolver _triangulation = new DelaunaySolver();

    // TV2: 2 thuật toán Voronoi nhận DTO từ TV1
    private static readonly List<IVoronoiSolver> _tv2Solvers = new()
    {
        new VoronoiFromDelaunaySolver(),
        new VoronoiHalfPlaneSolver()
    };

    private static int Main(string[] args)
    {
        string configPath = args.Length > 0 ? args[0] : Path.Combine("data", "configs", "config.json");
        try
        {
            _config = ConfigLoader.Load(configPath);
            Console.WriteLine($"Đã nạp cấu hình: {_config.ExperimentName} (seed={_config.RandomSeed})");
        }
        catch (GeometryException ex)
        {
            Console.WriteLine($"Lỗi cấu hình: {ex.Message}");
            return 1;
        }

        while (true)
        {
            Console.WriteLine();
            Console.WriteLine("===== GeoApp - Hinh hoc giai tich (Hull / Delaunay -> Voronoi) =====");
            Console.WriteLine("1. Sinh tap diem mau theo config (seed co dinh)");
            Console.WriteLine("2. Doc tap diem tu file CSV");
            Console.WriteLine("3. Chay solver TV1 (Hull x2, Delaunay)");
            Console.WriteLine("4. Chay pipeline TV1->TV2 (Delaunay DTO -> Voronoi x2)");
            Console.WriteLine("5. Luu tap diem hien tai ra CSV");
            Console.WriteLine("6. Benchmark 6 preset (xuat CSV + JSON)");
            Console.WriteLine("0. Thoat");
            Console.Write("Chon: ");

            switch (Console.ReadLine())
            {
                case "1": GeneratePoints(); break;
                case "2": LoadPoints(); break;
                case "3": RunTv1(); break;
                case "4": RunPipeline(); break;
                case "5": SavePoints(); break;
                case "6": RunBenchmarkPresets(); break;
                case "0": return 0;
                default: Console.WriteLine("Lua chon khong hop le."); break;
            }
        }
    }

    private static void GeneratePoints()
    {
        try
        {
            _points = new PointGenerator(_config).Load();
            Console.WriteLine($"Đã sinh {_points.Count} điểm (distribution={_config.Distribution}, seed={_config.RandomSeed}).");
        }
        catch (GeometryException ex) { Console.WriteLine($"Lỗi: {ex.Message}"); }
    }

    private static void LoadPoints()
    {
        string path = string.IsNullOrWhiteSpace(_config.DataPath)
            ? Path.Combine("data", "points.csv") : _config.DataPath;
        try
        {
            _points = PointSetCsvIO.ReadAll(path);
            Console.WriteLine($"Đã đọc {_points.Count} điểm từ {path}.");
        }
        catch (GeometryException ex) { Console.WriteLine($"Lỗi: {ex.Message}"); }
    }

    private static void EnsurePoints()
    {
        if (_points.Count == 0)
            throw new InvalidInputException("Chưa có tập điểm. Chọn 1 hoặc 2 trước.");
    }

    private static void RunTv1()
    {
        try
        {
            EnsurePoints();
            foreach (var solver in _tv1Solvers)
            {
                var result = solver.Solve(_points, _config);
                Console.WriteLine($"[TV1][{result.SolverName}] {result.Geometry.Count} phần tử, {result.ElapsedMs:0.###} ms, {result.Iterations} vòng lặp.");
            }
        }
        catch (GeometryException ex) { Console.WriteLine($"Lỗi: {ex.Message}"); }
    }

    private static void RunPipeline()
    {
        try
        {
            EnsurePoints();
            var pipeline = new SolverPipeline(_triangulation, _tv2Solvers[0]);
            var (delaunay, voronoi, totalMs) = pipeline.Run(_points, _config);
            Console.WriteLine($"[TV1] Delaunay DTO: {delaunay.Triangles.Count} tam giác, hợp lệ={delaunay.IsValidDelaunay(_config.ToleranceEps)}");
            foreach (var vs in _tv2Solvers)
            {
                var diagram = vs.BuildVoronoi(delaunay, _config);
                Console.WriteLine($"[TV2][{vs.Name}] {diagram.CellCount} ô (vô tận: {diagram.InfiniteCellCount}).");
            }
            Console.WriteLine($"Tổng pipeline: {totalMs:0.###} ms");
        }
        catch (GeometryException ex) { Console.WriteLine($"Lỗi: {ex.Message}"); }
    }

    private static void SavePoints()
    {
        try
        {
            EnsurePoints();
            string path = string.IsNullOrWhiteSpace(_config.ExportPath)
                ? Path.Combine("data", "outputs", "points_export.csv") : _config.ExportPath;
            PointSetCsvIO.WriteAll(path, _points);
            Console.WriteLine($"Đã lưu {_points.Count} điểm ra {path}.");
        }
        catch (GeometryException ex) { Console.WriteLine($"Lỗi: {ex.Message}"); }
    }

    private static void RunBenchmarkPresets()
    {
        string presetDir = Path.Combine("data", "Presets");
        if (!Directory.Exists(presetDir))
        {
            Console.WriteLine($"Không tìm thấy thư mục preset: {presetDir}");
            return;
        }

        var cases = new List<(string, IReadOnlyList<Point2D>, ExperimentConfig)>();
        foreach (var file in Directory.GetFiles(presetDir, "*.json").OrderBy(f => f))
        {
            var cfg = ConfigLoader.Load(file);
            cases.Add((cfg.ExperimentName, new PointGenerator(cfg).Load(), cfg));
        }

        var runner = new BenchmarkRunner(_tv1Solvers, _triangulation, _tv2Solvers);
        List<BenchmarkRecord> records;
        try
        {
            records = runner.Run(cases);
        }
        catch (GeometryException ex)
        {
            Console.WriteLine($"Lỗi benchmark (dữ liệu suy biến): {ex.Message}");
            return;
        }

        string outDir = Path.Combine("data", "outputs");
        Directory.CreateDirectory(outDir);
        string csvPath = Path.Combine(outDir, "benchmark_summary.csv");
        using (var writer = new StreamWriter(csvPath))
        {
            writer.WriteLine("preset,N,solver,member,elapsed_ms,elements,iterations");
            foreach (var r in records)
                writer.WriteLine(string.Create(CultureInfo.InvariantCulture,
                    $"{r.PresetName},{r.PointCountN},{r.SolverName},{r.Member},{r.ElapsedMs:0.###},{r.ElementCount},{r.Iterations}"));
        }
        Console.WriteLine($"Đã xuất {records.Count} dòng benchmark ra {csvPath}");
    }
}
