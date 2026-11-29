import { clipCell } from './geometry.js';
import { UtmConverter } from './utm.js';
import { importSpatialPoints } from './spatialData.js';

export const stationLimit = 500;
const boundaryLimit = 1500;
const cross = (ax, ay, bx, by) => ax * by - ay * bx;
const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];

function ringLocation([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j];
    const [bx, by] = ring[i];
    const dx = bx - ax;
    const dy = by - ay;
    if (Math.abs(cross(dx, dy, x - ax, y - ay)) <= 1e-7 * Math.hypot(dx, dy)
      && x >= Math.min(ax, bx) - 1e-7 && x <= Math.max(ax, bx) + 1e-7
      && y >= Math.min(ay, by) - 1e-7 && y <= Math.max(ay, by) + 1e-7) return 0;
    if ((ay > y) !== (by > y) && x < ax + (y - ay) * dx / dy) inside = !inside;
  }
  return inside ? 1 : -1;
}

export function insideCoverageArea(point, rings) {
  return ringLocation(point, rings[0]) >= 0 && rings.slice(1).every(ring => ringLocation(point, ring) <= 0);
}

function intersection(a, b, c, d) {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const denominator = cross(rx, ry, sx, sy);
  if (!denominator) return null;
  const qx = c[0] - a[0];
  const qy = c[1] - a[1];
  const t = cross(qx, qy, sx, sy) / denominator;
  const u = cross(qx, qy, rx, ry) / denominator;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * rx, a[1] + t * ry] : null;
}

export function findCoverageGap(inputSites, rings) {
  const sites = [...new Map(inputSites.map(point => [point.join(','), point])).values()];
  if (!sites.length) return { cells: [], point: null, radius: null };

  const vertices = rings.flat();
  const minX = Math.min(...vertices.map(point => point[0]));
  const maxX = Math.max(...vertices.map(point => point[0]));
  const minY = Math.min(...vertices.map(point => point[1]));
  const maxY = Math.max(...vertices.map(point => point[1]));
  const frame = [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]];
  const boundaryEdges = rings.flatMap(ring => ring.map((point, i) => [point, ring[(i + 1) % ring.length]]));
  let point = null;
  let bestSquared = -Infinity;

  function consider(candidate) {
    let nearestSquared = Infinity;
    for (const [x, y] of sites) {
      nearestSquared = Math.min(nearestSquared, (candidate[0] - x) ** 2 + (candidate[1] - y) ** 2);
      if (nearestSquared <= bestSquared) return;
    }
    bestSquared = nearestSquared;
    point = candidate;
  }

  vertices.forEach(consider);
  const cells = sites.map((site, index) => {
    let polygon = frame;
    for (let i = 0; i < sites.length && polygon.length; i++) {
      if (i !== index) polygon = clipCell(polygon, site, sites[i]);
    }
    // Each clipped cell has a single nearest site. A maximum is at a vertex
    // of the cell intersected with the domain, including edges of any holes.
    polygon.forEach((vertex, i) => {
      if (insideCoverageArea(vertex, rings)) consider(vertex);
      const next = polygon[(i + 1) % polygon.length];
      for (const [a, b] of boundaryEdges) {
        const hit = intersection(vertex, next, a, b);
        if (hit) consider(hit);
      }
    });
    return { site, polygon };
  });
  return { cells, point, radius: Math.sqrt(bestSquared) };
}

export function analyzeStations(stations, boundary) {
  const [lon, lat] = boundary[0][0];
  const converter = UtmConverter.forRegion(lon, lat);
  const project = point => converter.toPoint(...point);
  const unproject = point => converter.toGeographic(...point);
  const rings = boundary.map(ring => ring.map(project));
  const result = findCoverageGap(stations.map(project), rings);
  return {
    cells: result.cells.map(cell => cell.polygon.map(unproject)),
    radius: result.radius,
    point: result.point && unproject(result.point),
    contains: point => insideCoverageArea(project(point), rings),
  };
}

export function importCoverage(text, filename) {
  if (filename.toLowerCase().endsWith('.csv')) {
    return { stations: validateStationCount(importSpatialPoints(text, filename).points.map(point => point.lonLat)), boundary: null };
  }
  const json = JSON.parse(text.replace(/^\uFEFF/, ''));
  const geometries = json?.type === 'FeatureCollection' ? json.features?.map(feature => feature?.geometry)
    : [json?.type === 'Feature' ? json.geometry : json];
  if (!Array.isArray(geometries) || !geometries.length) throw new Error('GeoJSON chưa có dữ liệu.');

  let boundary = null;
  const stations = [];
  for (const geometry of geometries) {
    if (geometry?.type === 'Point') stations.push(readPosition(geometry.coordinates));
    else if (geometry?.type === 'MultiPoint' && Array.isArray(geometry.coordinates)) {
      stations.push(...geometry.coordinates.map(readPosition));
    } else if (geometry?.type === 'Polygon' && !boundary && Array.isArray(geometry.coordinates) && geometry.coordinates.length) {
      let vertexCount = 0;
      boundary = geometry.coordinates.map(coordinates => {
        if (!Array.isArray(coordinates) || coordinates.length < 4) throw new Error('Ranh giới phải có ít nhất ba đỉnh.');
        vertexCount += coordinates.length;
        if (vertexCount > boundaryLimit) throw new Error('Ranh giới được dùng tối đa 1.500 tọa độ.');
        const ring = coordinates.map(readPosition);
        if (!samePoint(ring[0], ring.at(-1))) throw new Error('Mỗi vòng của ranh giới GeoJSON phải khép kín.');
        ring.pop();
        if (new Set(ring.map(point => point.join(','))).size < 3) throw new Error('Ranh giới phải có ít nhất ba đỉnh khác nhau.');
        const origin = ring[0];
        const twiceArea = ring.reduce((sum, point, i) => {
          const next = ring[(i + 1) % ring.length];
          return sum + cross(point[0] - origin[0], point[1] - origin[1], next[0] - origin[0], next[1] - origin[1]);
        }, 0);
        if (twiceArea === 0) throw new Error('Ranh giới phải có diện tích lớn hơn 0.');
        return ring;
      });
    } else throw new Error('Dùng một Polygon và các Point hoặc MultiPoint trong GeoJSON.');
  }
  if (!stations.length && !boundary) throw new Error('Tệp chưa có trạm hoặc ranh giới.');
  return { stations: validateStationCount(stations), boundary };
}

function readPosition(position) {
  if (!Array.isArray(position) || !Number.isFinite(position[0]) || !Number.isFinite(position[1])
    || Math.abs(position[0]) > 180 || position[1] < -80 || position[1] > 84) {
    throw new Error('Tọa độ WGS84 nằm ngoài phạm vi UTM.');
  }
  return position.slice(0, 2);
}

function validateStationCount(stations) {
  if (stations.length > stationLimit) throw new Error('Tối đa 500 trạm trong một lần phân tích.');
  return stations;
}
