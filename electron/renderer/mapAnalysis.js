// Phân tích không gian địa lý WGS84: hull / Delaunay / Voronoi nửa mặt phẳng trên mặt phẳng UTM (tương đương GeoSpatialAnalysisService).
import { Delaunay } from 'd3-delaunay';
import { UtmConverter, distanceMeters } from './utm.js';
import { hullOf, clipCell } from './geometry.js';

export const pointCategories = [
  { id: 'FireStation', name: 'Trạm cứu hỏa' },
  { id: 'PopulationPoint', name: 'Khu dân cư' },
  { id: 'Custom', name: 'Tùy chọn' },
];

export const sampleHanoiPoints = [
  { id: 'fs1', lonLat: [105.8522, 21.0288], category: 'FireStation', label: 'Trạm PCCC Hoàn Kiếm' },
  { id: 'fs2', lonLat: [105.8195, 21.0338], category: 'FireStation', label: 'Trạm PCCC Ba Đình' },
  { id: 'fs3', lonLat: [105.8342, 21.0085], category: 'FireStation', label: 'Trạm PCCC Đống Đa' },
  { id: 'fs4', lonLat: [105.7985, 21.0365], category: 'FireStation', label: 'Trạm PCCC Cầu Giấy' },
  { id: 'fs5', lonLat: [105.8625, 21.0032], category: 'FireStation', label: 'Trạm PCCC Hai Bà Trưng' },
  { id: 'fs6', lonLat: [105.8045, 20.9955], category: 'FireStation', label: 'Trạm PCCC Thanh Xuân' },
  { id: 'pop1', lonLat: [105.841, 21.0215], category: 'PopulationPoint', label: 'KDC Văn Miếu' },
  { id: 'pop2', lonLat: [105.812, 21.018], category: 'PopulationPoint', label: 'KDC Giảng Võ' },
  { id: 'pop3', lonLat: [105.855, 21.015], category: 'PopulationPoint', label: 'KDC Trần Hưng Đạo' },
];

export const sampleHanoiArea = { minLon: 105.785, minLat: 20.985, maxLon: 105.875, maxLat: 21.05 };

function dedupe(points, toleranceMeters) {
  const unique = [];
  const tolSq = toleranceMeters * toleranceMeters;
  for (const p of points) {
    if (!unique.some(u => (u.planar[0] - p.planar[0]) ** 2 + (u.planar[1] - p.planar[1]) ** 2 <= tolSq)) unique.push(p);
  }
  return unique;
}

function polygonArea(polygon) {
  let area = 0;
  const [ox, oy] = polygon[0];
  for (let i = 1; i < polygon.length - 1; i++) {
    const [x1, y1] = polygon[i];
    const [x2, y2] = polygon[i + 1];
    area += (x1 - ox) * (y2 - oy) - (x2 - ox) * (y1 - oy);
  }
  return Math.abs(area) / 2.0;
}

// Cắt đa giác theo hình chữ nhật (Sutherland–Hodgman) trên mặt phẳng mét.
export function clipToBox(polygon, box) {
  let poly = polygon;
  const clip = (get, keep, intersect) => {
    if (!poly.length) return;
    const result = [];
    let prev = poly[poly.length - 1];
    let prevInside = keep(get(prev));
    for (const curr of poly) {
      const currInside = keep(get(curr));
      if (currInside !== prevInside) result.push(intersect(prev, curr));
      if (currInside) result.push(curr);
      prev = curr;
      prevInside = currInside;
    }
    poly = result;
  };
  clip(p => p[0], v => v >= box.minX, (a, b) => [box.minX, a[1] + ((box.minX - a[0]) * (b[1] - a[1])) / (b[0] - a[0])]);
  clip(p => p[0], v => v <= box.maxX, (a, b) => [box.maxX, a[1] + ((box.maxX - a[0]) * (b[1] - a[1])) / (b[0] - a[0])]);
  clip(p => p[1], v => v >= box.minY, (a, b) => [a[0] + ((box.minY - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), box.minY]);
  clip(p => p[1], v => v <= box.maxY, (a, b) => [a[0] + ((box.maxY - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), box.maxY]);
  return poly;
}

export function runGeoAnalysis(items, area, { hull = true, delaunay = true, voronoi = true } = {}) {
  if (!items.length) throw new Error('Chưa có điểm nào trên bản đồ.');
  const start = performance.now();
  const center = area
    ? [(area.minLon + area.maxLon) / 2, (area.minLat + area.maxLat) / 2]
    : [items.reduce((s, i) => s + i.lonLat[0], 0) / items.length, items.reduce((s, i) => s + i.lonLat[1], 0) / items.length];
  const converter = UtmConverter.forRegion(center[0], center[1]);
  const unique = dedupe(items.map(item => ({ item, planar: converter.toPoint(...item.lonLat) })), 0.01);
  const sites = unique.map(point => point.planar);
  const warnings = [];
  if (sites.length < items.length) warnings.push(`Đã gộp ${items.length - sites.length} điểm cách nhau không quá 1 cm.`);
  const hullVertices = hull || delaunay ? hullOf(sites) : [];

  const result = {
    crsCode: converter.crsCode, inputCount: items.length, uniqueCount: sites.length,
    elapsedMs: 0,
  };
  const toGeo = pts => pts.map(p => converter.toGeographic(p[0], p[1]));

  if (hull) {
    result.hull = toGeo(hullVertices);
    result.hullAreaSquareMeters = hullVertices.length > 2 ? polygonArea(hullVertices) : 0;
    result.hullPerimeterMeters = hullVertices.length > 2
      ? hullVertices.reduce((total, point, index) =>
        total + distanceMeters(point, hullVertices[(index + 1) % hullVertices.length]), 0)
      : 0;
  }

  if (delaunay) {
    result.delaunayEdges = [];
    result.delaunayTriangleCount = 0;
    result.longestDelaunayEdge = null;
    result.longestDelaunayEdgeMeters = 0;
    if (hullVertices.length < 3) {
      warnings.push(sites.length < 3
        ? 'Cần ít nhất 3 điểm khác nhau để dựng tam giác Delaunay.'
        : 'Các điểm thẳng hàng nên không tạo được tam giác Delaunay.');
    } else {
      const mesh = Delaunay.from(sites);
      const edges = new Set();
      result.delaunayTriangleCount = mesh.triangles.length / 3;
      for (let t = 0; t < mesh.triangles.length; t += 3) {
        for (const [a, b] of [[t, t + 1], [t + 1, t + 2], [t + 2, t]]) {
          const pa = mesh.triangles[a];
          const pb = mesh.triangles[b];
          const p = [mesh.points[2 * pa], mesh.points[2 * pa + 1]];
          const q = [mesh.points[2 * pb], mesh.points[2 * pb + 1]];
          const key = pa < pb ? `${pa}|${pb}` : `${pb}|${pa}`;
          if (!edges.has(key)) {
            edges.add(key);
            const edge = [converter.toGeographic(...p), converter.toGeographic(...q)];
            result.delaunayEdges.push(edge);
            const length = distanceMeters(p, q);
            if (length > result.longestDelaunayEdgeMeters) {
              result.longestDelaunayEdge = edge;
              result.longestDelaunayEdgeMeters = length;
            }
          }
        }
      }
    }
  }

  if (voronoi) {
    const siteBox = {
      minX: Math.min(...sites.map(p => p[0])), maxX: Math.max(...sites.map(p => p[0])),
      minY: Math.min(...sites.map(p => p[1])), maxY: Math.max(...sites.map(p => p[1])),
    };
    let boundary;
    if (area) {
      boundary = [[area.minLon, area.minLat], [area.maxLon, area.minLat],
        [area.maxLon, area.maxLat], [area.minLon, area.maxLat]].map(point => converter.toPoint(...point));
    } else {
      const diag = distanceMeters([siteBox.minX, siteBox.minY], [siteBox.maxX, siteBox.maxY]);
      const margin = Math.max(diag * 0.2, 200.0);
      const { minX, minY, maxX, maxY } = siteBox;
      boundary = [[minX - margin, minY - margin], [maxX + margin, minY - margin],
        [maxX + margin, maxY + margin], [minX - margin, maxY + margin]];
    }
    const cells = [];
    let totalArea = 0;
    sites.forEach((site, index) => {
      let polygon = boundary;
      for (let i = 0; i < sites.length && polygon.length; i++) {
        if (i !== index) polygon = clipCell(polygon, site, sites[i]);
      }
      if (polygon.length < 3) return;
      const areaM2 = polygonArea(polygon);
      if (areaM2 <= 0) return;
      totalArea += areaM2;
      const { id, label } = unique[index].item;
      cells.push({ id, label, site: converter.toGeographic(...site), polygon: toGeo(polygon), areaSquareMeters: areaM2 });
    });
    result.voronoiCells = cells;
    result.totalVoronoiAreaSquareMeters = totalArea;
    if (area && cells.length < sites.length) {
      warnings.push(`${sites.length - cells.length} ô Voronoi nằm ngoài vùng phân tích. Bỏ giới hạn vùng để hiển thị tất cả.`);
    }
  }

  result.warning = warnings.join(' ') || null;
  result.elapsedMs = performance.now() - start;
  return result;
}
