// Bộ chuyển đổi WGS84 (lon/lat) <-> UTM (mét), tương đương GeoApp.Core UtmCoordinateConverter.
const A = 6378137.0;
const F = 1.0 / 298.257223563;
const E2 = F * (2.0 - F);
const EP2 = E2 / (1.0 - E2);
const K0 = 0.9996;
const FALSE_EASTING = 500000.0;
const FALSE_NORTHING_SOUTH = 10000000.0;

const deg2rad = d => (d * Math.PI) / 180.0;
const rad2deg = r => (r * 180.0) / Math.PI;

export function determineUtmZone(longitude, latitude) {
  let zone = Math.min(Math.max(Math.floor((longitude + 180.0) / 6.0) + 1, 1), 60);
  if (longitude >= 180.0) zone = 60;
  if (latitude >= 56.0 && latitude < 64.0 && longitude >= 3.0 && longitude < 12.0) return 32;
  if (latitude >= 72.0 && latitude < 84.0) {
    if (longitude >= 0.0 && longitude < 9.0) return 31;
    if (longitude >= 9.0 && longitude < 21.0) return 33;
    if (longitude >= 21.0 && longitude < 33.0) return 35;
    if (longitude >= 33.0 && longitude < 42.0) return 37;
  }
  return zone;
}

function meridionalArc(latRad) {
  const e4 = E2 * E2;
  const e6 = e4 * E2;
  return A * (
    (1.0 - E2 / 4.0 - (3.0 * e4) / 64.0 - (5.0 * e6) / 256.0) * latRad
    - (3.0 * E2 / 8.0 + (3.0 * e4) / 32.0 + (45.0 * e6) / 1024.0) * Math.sin(2.0 * latRad)
    + ((15.0 * e4) / 256.0 + (45.0 * e6) / 1024.0) * Math.sin(4.0 * latRad)
    - ((35.0 * e6) / 3072.0) * Math.sin(6.0 * latRad));
}

export class UtmConverter {
  constructor(zone, isNorthern) {
    this.zone = zone;
    this.isNorthern = isNorthern;
    this.centralMeridian = (zone - 1) * 6.0 - 180.0 + 3.0;
    this.crsCode = `EPSG:${(isNorthern ? 32600 : 32700) + zone}`;
  }

  static forRegion(lon, lat) {
    if (!(lat >= -85.1 && lat <= 85.1)) throw new RangeError('UTM chỉ hỗ trợ vĩ độ [-85.1, 85.1].');
    return new UtmConverter(determineUtmZone(lon, lat), lat >= 0.0);
  }

  toPoint(lon, lat) {
    const latRad = deg2rad(lat);
    const lonRad = deg2rad(lon);
    const lon0 = deg2rad(this.centralMeridian);
    const sinLat = Math.sin(latRad);
    const cosLat = Math.cos(latRad);
    const tanLat = Math.tan(latRad);
    const n = A / Math.sqrt(1.0 - E2 * sinLat * sinLat);
    const t = tanLat * tanLat;
    const c = EP2 * cosLat * cosLat;
    const aTerm = cosLat * (lonRad - lon0);
    const m = meridionalArc(latRad);
    const a2 = aTerm * aTerm;
    const a3 = a2 * aTerm;
    const a4 = a3 * aTerm;
    const a5 = a4 * aTerm;
    const a6 = a5 * aTerm;
    const easting = FALSE_EASTING + K0 * n * (
      aTerm + ((1.0 - t + c) * a3) / 6.0
      + ((5.0 - 18.0 * t + t * t + 72.0 * c - 58.0 * EP2) * a5) / 120.0);
    let northing = K0 * (
      m + n * tanLat * (
        a2 / 2.0
        + ((5.0 - t + 9.0 * c + 4.0 * c * c) * a4) / 24.0
        + ((61.0 - 58.0 * t + t * t + 600.0 * c - 330.0 * EP2) * a6) / 720.0));
    if (!this.isNorthern) northing += FALSE_NORTHING_SOUTH;
    return [easting, northing];
  }

  toGeographic(x, y) {
    const px = x - FALSE_EASTING;
    const py = this.isNorthern ? y : y - FALSE_NORTHING_SOUTH;
    const m = py / K0;
    const e1 = (1.0 - Math.sqrt(1.0 - E2)) / (1.0 + Math.sqrt(1.0 - E2));
    const mu = m / (A * (1.0 - E2 / 4.0 - (3.0 * E2 * E2) / 64.0 - (5.0 * E2 ** 3) / 256.0));
    const e1Sq = e1 * e1;
    const e1Cu = e1Sq * e1;
    const e1Qu = e1Cu * e1;
    const phi1 = mu
      + ((3.0 * e1) / 2.0 - (27.0 * e1Cu) / 32.0) * Math.sin(2.0 * mu)
      + ((21.0 * e1Sq) / 16.0 - (55.0 * e1Qu) / 32.0) * Math.sin(4.0 * mu)
      + ((151.0 * e1Cu) / 96.0) * Math.sin(6.0 * mu)
      + ((1097.0 * e1Qu) / 512.0) * Math.sin(8.0 * mu);
    const sinPhi1 = Math.sin(phi1);
    const cosPhi1 = Math.cos(phi1);
    const tanPhi1 = Math.tan(phi1);
    const n1 = A / Math.sqrt(1.0 - E2 * sinPhi1 * sinPhi1);
    const r1 = (A * (1.0 - E2)) / (1.0 - E2 * sinPhi1 * sinPhi1) ** 1.5;
    const t1 = tanPhi1 * tanPhi1;
    const c1 = EP2 * cosPhi1 * cosPhi1;
    const d = px / (n1 * K0);
    const d2 = d * d;
    const d3 = d2 * d;
    const d4 = d3 * d;
    const d5 = d4 * d;
    const d6 = d5 * d;
    const latRad = phi1 - ((n1 * tanPhi1) / r1) * (
      d2 / 2.0
      - ((5.0 + 3.0 * t1 + 10.0 * c1 - 4.0 * c1 * c1 - 9.0 * EP2) * d4) / 24.0
      + ((61.0 + 90.0 * t1 + 298.0 * c1 + 45.0 * t1 * t1 - 252.0 * EP2 - 3.0 * c1 * c1) * d6) / 720.0);
    const lonRad = deg2rad(this.centralMeridian) + (
      d - ((1.0 + 2.0 * t1 + c1) * d3) / 6.0
      + ((5.0 - 2.0 * c1 + 28.0 * t1 - 3.0 * c1 * c1 + 8.0 * EP2 + 24.0 * t1 * t1) * d5) / 120.0
    ) / cosPhi1;
    return [Math.min(Math.max(rad2deg(lonRad), -180.0), 180.0), Math.min(Math.max(rad2deg(latRad), -90.0), 90.0)];
  }
}

export const distanceMeters = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
