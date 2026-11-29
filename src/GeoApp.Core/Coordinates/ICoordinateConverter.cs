using GeoApp.Core.Geometry;

namespace GeoApp.Core.Coordinates;

/// <summary>
/// Hợp đồng chuyển đổi hai chiều giữa tọa độ địa lý (WGS84 lon/lat) và tọa độ phẳng (mét).
/// </summary>
public interface ICoordinateConverter
{
    string CrsCode { get; }

    ProjectedCoordinate ToProjected(GeographicCoordinate geo);

    GeographicCoordinate ToGeographic(ProjectedCoordinate projected);

    Point2D ToPoint2D(GeographicCoordinate geo);

    GeographicCoordinate ToGeographic(Point2D point);
}
