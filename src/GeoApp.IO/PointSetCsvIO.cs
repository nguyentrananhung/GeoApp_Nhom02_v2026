using System.Globalization;
using GeoApp.Core.Exceptions;
using GeoApp.Core.Geometry;
using GeoApp.Core.Interfaces;

namespace GeoApp.IO;

/// <summary>Đọc/ghi tập điểm dưới dạng CSV với header "x,y" (chuẩn hóa, dùng InvariantCulture).</summary>
public sealed class PointSetCsvIO : IPointSetSource
{
    private readonly string _path;

    public PointSetCsvIO(string path) => _path = path;

    public IReadOnlyList<Point2D> Load() => ReadAll(_path);

    public static List<Point2D> ReadAll(string path)
    {
        if (!File.Exists(path))
            throw new InvalidInputException($"Không tìm thấy file dữ liệu: {path}");

        var points = new List<Point2D>();
        foreach (var (line, index) in File.ReadLines(path).Select((l, i) => (l, i)))
        {
            if (index == 0 || string.IsNullOrWhiteSpace(line))
                continue; // bỏ header và dòng trống

            var parts = line.Split(',');
            if (parts.Length != 2
                || !double.TryParse(parts[0], NumberStyles.Float, CultureInfo.InvariantCulture, out double x)
                || !double.TryParse(parts[1], NumberStyles.Float, CultureInfo.InvariantCulture, out double y)
                || double.IsNaN(x) || double.IsNaN(y) || double.IsInfinity(x) || double.IsInfinity(y))
                throw new InvalidInputException($"Dòng {index + 1} của {path} không hợp lệ: '{line}'");

            points.Add(new Point2D(x, y));
        }

        if (points.Count < 3)
            throw new EmptyPointSetException();

        return points;
    }

    public static void WriteAll(string path, IEnumerable<Point2D> points)
    {
        var dir = Path.GetDirectoryName(Path.GetFullPath(path));
        if (!string.IsNullOrEmpty(dir))
            Directory.CreateDirectory(dir);

        using var writer = new StreamWriter(path);
        writer.WriteLine("x,y");
        foreach (var p in points)
            writer.WriteLine(string.Create(CultureInfo.InvariantCulture, $"{p.X},{p.Y}"));
    }
}
