using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;
using GeoApp.Core.Runner;
using GeoApp.IO;

namespace GeoApp.Core.Tests;

/// <summary>
/// Kiểm thử Mock/Stub theo đúng quy tắc: inject vào SUT (SolverPipeline / BenchmarkRunner)
/// và xác minh hành vi của chính SUT — không test dữ liệu hard-coded bên trong Mock.
/// Mỗi Stub mô phỏng phân hệ của thành viên kia:
///   TV1_* : Stub IVoronoiSolver (phân hệ TV2) → test SolverPipeline bằng solver TV1 thực.
///   TV2_* : Stub ITriangulationSolver (phân hệ TV1) → test SolverPipeline bằng solver TV2 thực.
/// </summary>
public class MockTests
{
    private readonly ExperimentConfig _config = new()
    {
        ToleranceEps = 1e-9,
        MaxIterations = 10000
    };

    // ── Stub phân hệ TV2 (IVoronoiSolver) ── dùng khi test TV1 ─────────────────
    /// <summary>
    /// Stub IVoronoiSolver trả về 1 ô Voronoi giả, đếm số lần SolverPipeline gọi vào.
    /// Mục đích: giúp TV1 kiểm tra Pipeline gọi TV2 đúng 1 lần sau khi TV1 chạy xong.
    /// </summary>
    private sealed class VoronoiStubForTV1 : IVoronoiSolver
    {
        public string Name => "VoronoiStub";
        public int CallCount { get; private set; }
        public DelaunayTriangulation? ReceivedDto { get; private set; }

        public VoronoiDiagram BuildVoronoi(DelaunayTriangulation triangulation, ExperimentConfig config)
        {
            CallCount++;
            ReceivedDto = triangulation;
            // Trả về diagram giả với 1 ô cho mỗi site — không phụ thuộc vào bất kỳ thuật toán Voronoi thực nào
            var cells = triangulation.Sites
                .Select(s => new VoronoiCell(s, Array.Empty<Point2D>()))
                .ToList();
            return new VoronoiDiagram { Cells = cells, Sites = triangulation.Sites };
        }
    }

    // ── Stub phân hệ TV1 (ITriangulationSolver) ── dùng khi test TV2 ───────────
    /// <summary>
    /// Stub ITriangulationSolver trả về DTO cố định 2 tam giác,
    /// đếm số lần SolverPipeline gọi Triangulate và ghi lại tập điểm đầu vào.
    /// Mục đích: giúp TV2 kiểm tra Pipeline nhận đúng DTO từ TV1 trước khi gọi vào TV2.
    /// </summary>
    private sealed class TriangulationStubForTV2 : ITriangulationSolver
    {
        public string Name => "TriangulationStub";
        public int CallCount { get; private set; }
        public IReadOnlyList<Point2D>? ReceivedPoints { get; private set; }

        private static readonly IReadOnlyList<Triangle> _fixedTriangles =
        [
            new Triangle(new Point2D(0, 0), new Point2D(10, 0), new Point2D(5, 10)),
            new Triangle(new Point2D(10, 0), new Point2D(10, 10), new Point2D(5, 10)),
        ];

        public DelaunayTriangulation Triangulate(IReadOnlyList<Point2D> points, ExperimentConfig config)
        {
            CallCount++;
            ReceivedPoints = points;
            return new DelaunayTriangulation
            {
                Sites = points,
                Triangles = _fixedTriangles,
                SourcePointCount = points.Count
            };
        }
    }

    // ── Stub ISolver chỉ dùng để kiểm thử BenchmarkRunner ──────────────────────
    /// <summary>
    /// Stub ISolver ghi lại số lần gọi và config cuối cùng được truyền vào.
    /// Dùng trong BenchmarkRunner để xác minh runner điều phối đúng danh sách solver.
    /// </summary>
    private sealed class RecordingSolverStub : ISolver
    {
        public string Name => "RecordingStub";
        public int CallCount { get; private set; }
        public ExperimentConfig? LastConfig { get; private set; }

        public SolverResult Solve(IReadOnlyList<Point2D> points, ExperimentConfig config)
        {
            CallCount++;
            LastConfig = config;
            return new SolverResult
            {
                SolverName = Name,
                Geometry = Array.Empty<object>(),
                ElapsedMs = 0.1,
                Iterations = 0
            };
        }
    }

    // ════════════════════════════════════════════════════════════════════════════
    // TV1_*: inject Stub TV2 vào SolverPipeline — test hành vi của Pipeline + TV1
    // ════════════════════════════════════════════════════════════════════════════

    /// <summary>
    /// SUT: SolverPipeline với DelaunaySolver thực (TV1) và VoronoiStub (giả TV2).
    /// Xác minh: Pipeline gọi BuildVoronoi đúng 1 lần và truyền đúng DTO Delaunay
    /// sang Stub — không thể pass nếu Pipeline bỏ qua giai đoạn TV1 hoặc TV2.
    /// </summary>
    [Fact]
    public void TV1_Pipeline_CallsVoronoiStubExactlyOnce_WithDelaunayDtoFromTV1()
    {
        // Arrange
        var tv2Stub = new VoronoiStubForTV1();
        var tv1Real = new GeoApp.Core.TV1.Solvers.DelaunaySolver();
        var pipeline = new SolverPipeline(tv1Real, tv2Stub);

        var points = PointGenerator.Generate(10, "uniform", seed: 1);

        // Act
        var (delaunay, voronoi, _) = pipeline.Run(points, _config);

        // Assert — kiểm tra hành vi của SolverPipeline, không phải của Stub
        Assert.Equal(1, tv2Stub.CallCount);                               // Pipeline gọi TV2 đúng 1 lần
        Assert.NotNull(tv2Stub.ReceivedDto);                              // Pipeline truyền DTO vào TV2
        Assert.Equal(delaunay.Triangles.Count, tv2Stub.ReceivedDto!.Triangles.Count); // DTO là chính xác DTO từ TV1
        Assert.Equal(points.Count, tv2Stub.ReceivedDto.SourcePointCount); // DTO mang đúng số điểm đầu vào
        Assert.Equal(points.Count, voronoi.CellCount);                    // Voronoi có đúng số ô = Stub trả về
    }

    /// <summary>
    /// SUT: SolverPipeline với DelaunaySolver thực (TV1) và VoronoiStub (giả TV2).
    /// Xác minh: DTO Delaunay từ TV1 hợp lệ (IsValidDelaunay) trước khi Pipeline
    /// truyền sang TV2 — phát hiện lỗi nếu TV1 xây dựng tam giác hóa sai.
    /// </summary>
    [Fact]
    public void TV1_Pipeline_DelaunayDtoPassedToTV2Stub_IsValidDelaunay()
    {
        // Arrange
        var tv2Stub = new VoronoiStubForTV1();
        var tv1Real = new GeoApp.Core.TV1.Solvers.DelaunaySolver();
        var pipeline = new SolverPipeline(tv1Real, tv2Stub);

        var points = PointGenerator.Generate(15, "circle", seed: 42);

        // Act
        pipeline.Run(points, _config);

        // Assert — DTO TV1 xuất ra phải thỏa điều kiện empty-circumcircle Delaunay
        Assert.NotNull(tv2Stub.ReceivedDto);
        Assert.True(tv2Stub.ReceivedDto!.IsValidDelaunay(_config.ToleranceEps),
            "DTO Delaunay TV1 truyền sang TV2 không thỏa điều kiện empty circumcircle.");
        Assert.Equal(tv2Stub.ReceivedDto.Sites.Count, tv2Stub.ReceivedDto.SourcePointCount);
    }

    // ════════════════════════════════════════════════════════════════════════════
    // TV2_*: inject Stub TV1 vào SolverPipeline — test hành vi của Pipeline + TV2
    // ════════════════════════════════════════════════════════════════════════════

    /// <summary>
    /// SUT: SolverPipeline với TriangulationStub (giả TV1) và VoronoiHalfPlaneSolver thực (TV2).
    /// Xác minh: Pipeline gọi Triangulate đúng 1 lần, TV2 nhận đúng DTO từ Stub
    /// và tạo ra Voronoi hợp lệ — phát hiện lỗi nếu TV2 không xử lý đúng DTO đầu vào.
    /// </summary>
    [Fact]
    public void TV2_Pipeline_CallsTriangulationStubExactlyOnce_AndProducesValidVoronoi()
    {
        // Arrange
        var tv1Stub = new TriangulationStubForTV2();
        var tv2Real = new GeoApp.Core.TV2.Solvers.VoronoiHalfPlaneSolver();
        var pipeline = new SolverPipeline(tv1Stub, tv2Real);

        // Dùng 10 điểm phân bố đều — Stub sẽ bỏ qua và trả về 2 tam giác cố định
        var points = PointGenerator.Generate(10, "uniform", seed: 7);

        // Act
        var (_, voronoi, _) = pipeline.Run(points, _config);

        // Assert — kiểm tra hành vi của SolverPipeline + TV2 thực
        Assert.Equal(1, tv1Stub.CallCount);                       // Pipeline gọi TV1 đúng 1 lần
        Assert.Equal(points, tv1Stub.ReceivedPoints);             // Pipeline truyền đúng tập điểm vào TV1
        Assert.True(voronoi.CellCount > 0,                        // TV2 thực tạo ra ít nhất 1 ô Voronoi
            "VoronoiHalfPlaneSolver (TV2) không tạo được ô Voronoi nào từ DTO của Stub.");
        Assert.Equal(points.Count, voronoi.CellCount);            // Mỗi site phải có đúng 1 ô
    }

    /// <summary>
    /// SUT: BenchmarkRunner với 2 ISolver stub (ghi số lần gọi) và TriangulationStub + VoronoiStub.
    /// Xác minh: BenchmarkRunner gọi đúng mỗi ISolver 1 lần trên mỗi preset,
    /// config được truyền chính xác tới từng solver — phát hiện lỗi nếu BenchmarkRunner
    /// bỏ sót solver hoặc truyền sai config.
    /// </summary>
    [Fact]
    public void TV2_BenchmarkRunner_CallsEachSolverOncePerPreset_WithCorrectConfig()
    {
        // Arrange
        var stubSolver1 = new RecordingSolverStub();
        var stubSolver2 = new RecordingSolverStub();
        var tv1Stub = new TriangulationStubForTV2();
        var tv2Stub = new VoronoiStubForTV1();

        var runner = new BenchmarkRunner(
            tv1Solvers: [stubSolver1, stubSolver2],
            triangulationSolver: tv1Stub,
            tv2Solvers: [tv2Stub]);

        var points = PointGenerator.Generate(8, "grid", seed: 3);
        var customConfig = new ExperimentConfig { ToleranceEps = 1e-6, MaxIterations = 500 };
        IReadOnlyList<(string PresetName, IReadOnlyList<Point2D> Points, ExperimentConfig Config)> cases =
            [("TestPreset", points, customConfig)];

        // Act
        var records = runner.Run(cases);

        // Assert — kiểm tra BenchmarkRunner điều phối đúng
        Assert.Equal(1, stubSolver1.CallCount);                   // Runner gọi ISolver 1 đúng 1 lần
        Assert.Equal(1, stubSolver2.CallCount);                   // Runner gọi ISolver 2 đúng 1 lần
        Assert.Equal(1e-6, stubSolver1.LastConfig!.ToleranceEps); // Config truyền chính xác tới solver 1
        Assert.Equal(1e-6, stubSolver2.LastConfig!.ToleranceEps); // Config truyền chính xác tới solver 2
        Assert.Equal(1, tv2Stub.CallCount);                       // Runner gọi IVoronoiSolver đúng 1 lần
        // 2 ISolver stub + 1 ITriangulationSolver stub + 1 IVoronoiSolver stub = 4 bản ghi
        Assert.Equal(4, records.Count);
        Assert.All(records, r => Assert.Equal("TestPreset", r.PresetName));
    }
}
