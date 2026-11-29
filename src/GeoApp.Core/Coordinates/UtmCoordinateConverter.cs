using GeoApp.Core.Geometry;

namespace GeoApp.Core.Coordinates;

/// <summary>
/// Bộ chuyển đổi tọa độ hai chiều giữa WGS84 (longitude, latitude) và hệ tọa độ chiếu UTM (đơn vị: mét).
/// Tự động xác định múi chiếu UTM (EPSG:326xx / EPSG:327xx) phù hợp với khu vực phân tích.
/// </summary>
public sealed class UtmCoordinateConverter : ICoordinateConverter
{
    private const double SemiMajorAxis = 6378137.0; // WGS84 a (m)
    private const double Flattening = 1.0 / 298.257223563; // WGS84 f
    private const double EccentricitySq = Flattening * (2.0 - Flattening); // e^2
    private const double SecondEccentricitySq = EccentricitySq / (1.0 - EccentricitySq); // e'^2
    private const double ScaleFactor = 0.9996; // k0
    private const double FalseEasting = 500000.0;
    private const double FalseNorthingSouth = 10000000.0;

    public int Zone { get; }
    public bool IsNorthernHemisphere { get; }
    public double CentralMeridianDegrees { get; }
    public string CrsCode { get; }

    public UtmCoordinateConverter(int zone, bool isNorthernHemisphere)
    {
        if (zone < 1 || zone > 60)
            throw new ArgumentOutOfRangeException(nameof(zone), zone, "Múi UTM phải nằm trong khoảng [1, 60].");

        Zone = zone;
        IsNorthernHemisphere = isNorthernHemisphere;
        CentralMeridianDegrees = (zone - 1) * 6.0 - 180.0 + 3.0;
        CrsCode = $"EPSG:{(isNorthernHemisphere ? 32600 : 32700) + zone}";
    }

    /// <summary>
    /// Tạo bộ chuyển đổi UTM phù hợp với tâm của khu vực địa lý.
    /// </summary>
    public static UtmCoordinateConverter ForRegion(GeographicCoordinate center)
    {
        ValidateUtmLatitude(center.Latitude);
        int zone = DetermineUtmZone(center.Longitude, center.Latitude);
        return new UtmCoordinateConverter(zone, center.Latitude >= 0.0);
    }

    /// <summary>
    /// Tạo bộ chuyển đổi UTM phù hợp với danh sách tọa độ địa lý (dựa trên tâm vùng bao).
    /// </summary>
    public static UtmCoordinateConverter ForPoints(IReadOnlyCollection<GeographicCoordinate> points)
    {
        ArgumentNullException.ThrowIfNull(points);
        if (points.Count == 0)
            throw new ArgumentException("Cần ít nhất một tọa độ địa lý để xác định múi chiếu UTM.", nameof(points));

        double avgLon = points.Average(p => p.Longitude);
        double avgLat = points.Average(p => p.Latitude);
        return ForRegion(new GeographicCoordinate(avgLon, avgLat));
    }

    public static int DetermineUtmZone(double longitude, double latitude)
    {
        int zone = Math.Clamp((int)Math.Floor((longitude + 180.0) / 6.0) + 1, 1, 60);
        if (longitude >= 180.0)
            zone = 60;

        // Xử lý ngoại lệ múi UTM chuẩn tại Na Uy và Svalbard
        if (latitude >= 56.0 && latitude < 64.0 && longitude >= 3.0 && longitude < 12.0)
            return 32;

        if (latitude >= 72.0 && latitude < 84.0)
        {
            if (longitude >= 0.0 && longitude < 9.0) return 31;
            if (longitude >= 9.0 && longitude < 21.0) return 33;
            if (longitude >= 21.0 && longitude < 33.0) return 35;
            if (longitude >= 33.0 && longitude < 42.0) return 37;
        }

        return zone;
    }

    public ProjectedCoordinate ToProjected(GeographicCoordinate geo)
    {
        ValidateUtmLatitude(geo.Latitude);

        double latRad = DegreesToRadians(geo.Latitude);
        double lonRad = DegreesToRadians(geo.Longitude);
        double lon0Rad = DegreesToRadians(CentralMeridianDegrees);

        double sinLat = Math.Sin(latRad);
        double cosLat = Math.Cos(latRad);
        double tanLat = Math.Tan(latRad);

        double n = SemiMajorAxis / Math.Sqrt(1.0 - EccentricitySq * sinLat * sinLat);
        double t = tanLat * tanLat;
        double c = SecondEccentricitySq * cosLat * cosLat;
        double aTerm = cosLat * (lonRad - lon0Rad);
        double m = MeridionalArc(latRad);

        double a2 = aTerm * aTerm;
        double a3 = a2 * aTerm;
        double a4 = a3 * aTerm;
        double a5 = a4 * aTerm;
        double a6 = a5 * aTerm;

        double easting = FalseEasting + ScaleFactor * n * (
            aTerm
            + (1.0 - t + c) * a3 / 6.0
            + (5.0 - 18.0 * t + t * t + 72.0 * c - 58.0 * SecondEccentricitySq) * a5 / 120.0);

        double northing = ScaleFactor * (
            m + n * tanLat * (
                a2 / 2.0
                + (5.0 - t + 9.0 * c + 4.0 * c * c) * a4 / 24.0
                + (61.0 - 58.0 * t + t * t + 600.0 * c - 330.0 * SecondEccentricitySq) * a6 / 720.0));

        if (!IsNorthernHemisphere)
            northing += FalseNorthingSouth;

        return new ProjectedCoordinate(easting, northing, CrsCode);
    }

    public GeographicCoordinate ToGeographic(ProjectedCoordinate projected)
    {
        if (!string.Equals(projected.CrsCode, CrsCode, StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException($"CRS không khớp: kỳ vọng '{CrsCode}', nhận được '{projected.CrsCode}'.", nameof(projected));

        double x = projected.X - FalseEasting;
        double y = IsNorthernHemisphere ? projected.Y : projected.Y - FalseNorthingSouth;

        double m = y / ScaleFactor;
        double e1 = (1.0 - Math.Sqrt(1.0 - EccentricitySq)) / (1.0 + Math.Sqrt(1.0 - EccentricitySq));
        double mu = m / (SemiMajorAxis * (1.0 - EccentricitySq / 4.0 - 3.0 * EccentricitySq * EccentricitySq / 64.0 - 5.0 * Math.Pow(EccentricitySq, 3) / 256.0));

        double e1Sq = e1 * e1;
        double e1Cu = e1Sq * e1;
        double e1Qu = e1Cu * e1;

        double phi1 = mu
            + (3.0 * e1 / 2.0 - 27.0 * e1Cu / 32.0) * Math.Sin(2.0 * mu)
            + (21.0 * e1Sq / 16.0 - 55.0 * e1Qu / 32.0) * Math.Sin(4.0 * mu)
            + (151.0 * e1Cu / 96.0) * Math.Sin(6.0 * mu)
            + (1097.0 * e1Qu / 512.0) * Math.Sin(8.0 * mu);

        double sinPhi1 = Math.Sin(phi1);
        double cosPhi1 = Math.Cos(phi1);
        double tanPhi1 = Math.Tan(phi1);

        double n1 = SemiMajorAxis / Math.Sqrt(1.0 - EccentricitySq * sinPhi1 * sinPhi1);
        double r1 = SemiMajorAxis * (1.0 - EccentricitySq) / Math.Pow(1.0 - EccentricitySq * sinPhi1 * sinPhi1, 1.5);
        double t1 = tanPhi1 * tanPhi1;
        double c1 = SecondEccentricitySq * cosPhi1 * cosPhi1;
        double d = x / (n1 * ScaleFactor);

        double d2 = d * d;
        double d3 = d2 * d;
        double d4 = d3 * d;
        double d5 = d4 * d;
        double d6 = d5 * d;

        double latRad = phi1 - (n1 * tanPhi1 / r1) * (
            d2 / 2.0
            - (5.0 + 3.0 * t1 + 10.0 * c1 - 4.0 * c1 * c1 - 9.0 * SecondEccentricitySq) * d4 / 24.0
            + (61.0 + 90.0 * t1 + 298.0 * c1 + 45.0 * t1 * t1 - 252.0 * SecondEccentricitySq - 3.0 * c1 * c1) * d6 / 720.0);

        double lon0Rad = DegreesToRadians(CentralMeridianDegrees);
        double lonRad = lon0Rad + (
            d
            - (1.0 + 2.0 * t1 + c1) * d3 / 6.0
            + (5.0 - 2.0 * c1 + 28.0 * t1 - 3.0 * c1 * c1 + 8.0 * SecondEccentricitySq + 24.0 * t1 * t1) * d5 / 120.0
        ) / cosPhi1;

        double lonDeg = Math.Clamp(RadiansToDegrees(lonRad), -180.0, 180.0);
        double latDeg = Math.Clamp(RadiansToDegrees(latRad), -90.0, 90.0);
        return new GeographicCoordinate(lonDeg, latDeg);
    }

    public Point2D ToPoint2D(GeographicCoordinate geo)
    {
        var projected = ToProjected(geo);
        return new Point2D(projected.X, projected.Y);
    }

    public GeographicCoordinate ToGeographic(Point2D point) =>
        ToGeographic(new ProjectedCoordinate(point.X, point.Y, CrsCode));

    private static double MeridionalArc(double latRad)
    {
        double e4 = EccentricitySq * EccentricitySq;
        double e6 = e4 * EccentricitySq;
        return SemiMajorAxis * (
            (1.0 - EccentricitySq / 4.0 - 3.0 * e4 / 64.0 - 5.0 * e6 / 256.0) * latRad
            - (3.0 * EccentricitySq / 8.0 + 3.0 * e4 / 32.0 + 45.0 * e6 / 1024.0) * Math.Sin(2.0 * latRad)
            + (15.0 * e4 / 256.0 + 45.0 * e6 / 1024.0) * Math.Sin(4.0 * latRad)
            - (35.0 * e6 / 3072.0) * Math.Sin(6.0 * latRad));
    }

    private static void ValidateUtmLatitude(double latitude)
    {
        if (!double.IsFinite(latitude) || latitude < -85.1 || latitude > 85.1)
            throw new ArgumentOutOfRangeException(nameof(latitude), latitude, "Phép chiếu UTM chỉ hỗ trợ vĩ độ trong khoảng [-85.1, 85.1].");
    }

    private static double DegreesToRadians(double degrees) => degrees * (Math.PI / 180.0);
    private static double RadiansToDegrees(double radians) => radians * (180.0 / Math.PI);
}
