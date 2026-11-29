using System.Diagnostics;
using GeoApp.Core.Coordinates;
using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;
using GeoApp.Core.Models;
using GeoApp.Core.TV1.Solvers;
using GeoApp.Core.TV2.Solvers;

namespace GeoApp.Desktop;

public sealed record GeoVoronoiCellResult(
    GeographicCoordinate Site,
    IReadOnlyList<GeographicCoordinate> Polygon,
    double AreaSquareMeters,
    bool IsClippedToBoundary);

public sealed class GeoSpatialAnalysisResult
{
    public string CrsCode { get; init; } = "";
    public int InputPointCount { get; init; }
    public int UniqueSiteCount { get; init; }
    public IReadOnlyList<GeographicCoordinate>? HullVertices { get; set; }
    public double HullAreaSquareMeters { get; set; }
    public IReadOnlyList<(GeographicCoordinate A, GeographicCoordinate B)>? DelaunayEdges { get; set; }
    public int DelaunayTriangleCount { get; set; }
    public IReadOnlyList<GeoVoronoiCellResult>? VoronoiCells { get; set; }
    public double TotalVoronoiAreaSquareMeters { get; set; }
    public double ElapsedMs { get; set; }
    public string? WarningMessage { get; set; }
}

/// <summary>
/// Lớp điều phối kết nối dữ liệu bản đồ địa lý (WGS84) với Geometry Engine (Point2D mét)
/// thông qua ICoordinateConverter. Không viết lại thuật toán cốt lõi.
/// </summary>
public sealed class GeoSpatialAnalysisService
{
    private readonly ITriangulationSolver _delaunaySolver = new DelaunaySolver();
    private readonly IVoronoiSolver _voronoiSolver = new VoronoiHalfPlaneSolver();

    public GeoSpatialAnalysisResult RunConvexHull(
        IReadOnlyList<GeoPointItem> items,
        GeoBoundingBox? analysisArea = null)
    {
        return Execute(items, analysisArea, runHull: true, runDelaunay: false, runVoronoi: false);
    }

    public GeoSpatialAnalysisResult RunDelaunay(
        IReadOnlyList<GeoPointItem> items,
        GeoBoundingBox? analysisArea = null)
    {
        return Execute(items, analysisArea, runHull: false, runDelaunay: true, runVoronoi: false);
    }

    public GeoSpatialAnalysisResult RunVoronoi(
        IReadOnlyList<GeoPointItem> items,
        GeoBoundingBox? analysisArea = null)
    {
        return Execute(items, analysisArea, runHull: false, runDelaunay: true, runVoronoi: true);
    }

    public GeoSpatialAnalysisResult RunAll(
        IReadOnlyList<GeoPointItem> items,
        GeoBoundingBox? analysisArea = null)
    {
        return Execute(items, analysisArea, runHull: true, runDelaunay: true, runVoronoi: true);
    }

    private GeoSpatialAnalysisResult Execute(
        IReadOnlyList<GeoPointItem> items,
        GeoBoundingBox? analysisArea,
        bool runHull,
        bool runDelaunay,
        bool runVoronoi)
    {
        ArgumentNullException.ThrowIfNull(items);
        if (items.Count == 0)
            throw new EmptyPointSetException();

        var sw = Stopwatch.StartNew();

        // 1. Chọn hệ tọa độ chiếu UTM phù hợp với khu vực phân tích
        var center = analysisArea?.Center ?? new GeographicCoordinate(
            items.Average(i => i.Coordinate.Longitude),
            items.Average(i => i.Coordinate.Latitude));
        ICoordinateConverter converter = UtmCoordinateConverter.ForRegion(center);

        // 2. Chuyển đổi (lon, lat) -> Point2D (mét) và loại bỏ điểm trùng lặp
        var projectedAll = items.Select(i => converter.ToPoint2D(i.Coordinate)).ToList();
        var uniqueSites = DeduplicatePoints(projectedAll, toleranceMeters: 0.01);

        string? warning = uniqueSites.Count < projectedAll.Count
            ? $"Đã gộp {projectedAll.Count - uniqueSites.Count} điểm trùng vị trí."
            : null;

        if (uniqueSites.Count < 3)
            throw new EmptyPointSetException();

        var config = new ExperimentConfig
        {
            ExperimentName = "RealWorldMap",
            PointCount = uniqueSites.Count,
            ToleranceEps = 1e-6
        };

        var result = new GeoSpatialAnalysisResult
        {
            CrsCode = converter.CrsCode,
            InputPointCount = items.Count,
            UniqueSiteCount = uniqueSites.Count,
            WarningMessage = warning
        };

        // 3. Convex Hull (tái sử dụng ConvexHullCalculator.MonotoneChain)
        if (runHull)
        {
            var hull = ConvexHullCalculator.MonotoneChain(uniqueSites, config.ToleranceEps);
            result.HullVertices = hull.Vertices.Select(converter.ToGeographic).ToList();
            result.HullAreaSquareMeters = PolygonClipper.ComputeArea(hull.Vertices);
        }

        // 4. Delaunay Triangulation (tái sử dụng DelaunaySolver)
        DelaunayTriangulation? triangulation = null;
        if (runDelaunay || runVoronoi)
        {
            triangulation = _delaunaySolver.Triangulate(uniqueSites, config);
            if (runDelaunay)
            {
                result.DelaunayTriangleCount = triangulation.Triangles.Count;
                result.DelaunayEdges = ExtractUniqueEdges(triangulation)
                    .Select(e => (converter.ToGeographic(e.A), converter.ToGeographic(e.B)))
                    .ToList();
            }
        }

        // 5. Voronoi Diagram (tái sử dụng VoronoiHalfPlaneSolver + cắt theo khu vực phân tích)
        if (runVoronoi && triangulation is not null)
        {
            var voronoi = _voronoiSolver.BuildVoronoi(triangulation, config);
            var clipBox = ComputeClipBox(uniqueSites, analysisArea, converter);

            var cells = new List<GeoVoronoiCellResult>();
            double totalArea = 0.0;

            foreach (var cell in voronoi.Cells)
            {
                var clipped = PolygonClipper.ClipToBox(cell.Vertices, clipBox, config.ToleranceEps);
                if (clipped.Count < 3)
                    continue;

                double area = PolygonClipper.ComputeArea(clipped);
                totalArea += area;

                cells.Add(new GeoVoronoiCellResult(
                    converter.ToGeographic(cell.Site),
                    clipped.Select(converter.ToGeographic).ToList(),
                    area,
                    cell.IsInfinite));
            }

            result.VoronoiCells = cells;
            result.TotalVoronoiAreaSquareMeters = totalArea;
        }

        sw.Stop();
        result.ElapsedMs = sw.Elapsed.TotalMilliseconds;
        return result;
    }

    private static BoundingBox ComputeClipBox(
        IReadOnlyList<Point2D> sites,
        GeoBoundingBox? analysisArea,
        ICoordinateConverter converter)
    {
        if (analysisArea is { } area)
        {
            var corners = new[]
            {
                converter.ToPoint2D(new GeographicCoordinate(area.MinLongitude, area.MinLatitude)),
                converter.ToPoint2D(new GeographicCoordinate(area.MaxLongitude, area.MinLatitude)),
                converter.ToPoint2D(new GeographicCoordinate(area.MaxLongitude, area.MaxLatitude)),
                converter.ToPoint2D(new GeographicCoordinate(area.MinLongitude, area.MaxLatitude))
            };
            return BoundingBox.FromPoints(corners);
        }

        var siteBox = BoundingBox.FromPoints(sites);
        double margin = Math.Max(siteBox.Diagonal * 0.2, 200.0);
        return siteBox.Expand(margin);
    }

    private static List<Point2D> DeduplicatePoints(IReadOnlyList<Point2D> points, double toleranceMeters)
    {
        var unique = new List<Point2D>(points.Count);
        double tolSq = toleranceMeters * toleranceMeters;
        foreach (var p in points)
        {
            if (!unique.Any(u => u.DistanceSquaredTo(p) <= tolSq))
                unique.Add(p);
        }
        return unique;
    }

    private static IEnumerable<(Point2D A, Point2D B)> ExtractUniqueEdges(DelaunayTriangulation triangulation)
    {
        var seen = new HashSet<(Point2D, Point2D)>();
        foreach (var tri in triangulation.Triangles)
        {
            foreach (var edge in tri.Edges())
            {
                var key = ComparePoint(edge.A, edge.B) <= 0 ? (edge.A, edge.B) : (edge.B, edge.A);
                if (seen.Add(key))
                    yield return key;
            }
        }
    }

    private static int ComparePoint(Point2D a, Point2D b)
    {
        int cmp = a.X.CompareTo(b.X);
        return cmp != 0 ? cmp : a.Y.CompareTo(b.Y);
    }
}
