using GeoApp.Core.Geometry;

namespace GeoApp.Core.Interfaces;

/// <summary>Nguồn dữ liệu tập điểm (sinh ngẫu nhiên hoặc đọc file).</summary>
public interface IPointSetSource
{
    IReadOnlyList<Point2D> Load();
}
