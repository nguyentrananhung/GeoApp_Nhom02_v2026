import test from 'node:test';
import assert from 'node:assert/strict';
import { runGeoAnalysis } from '../mapAnalysis.js';
import { exportSpatialAnalysis, importSpatialPoints, scenarios } from '../spatialData.js';

const area = { minLon: 104.98, minLat: 21.01, maxLon: 105.02, maxLat: 21.05 };
const point = (id, lon, lat) => ({ id, label: id, category: 'Mẫu', lonLat: [lon, lat] });

test('Một điểm tạo một ô bao toàn vùng, hai điểm chia cùng vùng thành hai ô', () => {
  const west = point('Tây', 104.99, 21.03);
  const east = point('Đông', 105.01, 21.03);
  const one = runGeoAnalysis([west], area);
  const two = runGeoAnalysis([west, east], area);

  assert.deepEqual(one.voronoiCells.map(cell => cell.label), ['Tây']);
  assert.equal(one.voronoiCells[0].polygon.length, 4);
  assert.equal(one.delaunayTriangleCount, 0);
  assert.deepEqual(two.voronoiCells.map(cell => cell.label), ['Tây', 'Đông']);
  assert.equal(two.delaunayTriangleCount, 0);
  for (const cell of two.voronoiCells) {
    assert.ok(Math.abs(cell.areaSquareMeters / one.totalVoronoiAreaSquareMeters - 0.5) < 0.01);
  }
});

test('Tập thẳng hàng và điểm trùng vẫn tạo Voronoi, Delaunay báo lý do', () => {
  const points = [point('A', 105, 21.02), point('B', 105, 21.03), point('C', 105, 21.04), point('D', 105, 21.04)];
  const result = runGeoAnalysis(points, area);
  assert.equal(result.inputCount, 4);
  assert.equal(result.uniqueCount, 3);
  assert.equal(result.voronoiCells.length, 3);
  assert.equal(result.delaunayTriangleCount, 0);
  assert.match(result.warning, /thẳng hàng/);
});

test('CSV đọc dấu phẩy, dấu ngoặc kép và tên nhóm trong nhãn', () => {
  const input = '\uFEFFlongitude,latitude,label,category\r\n105.85,21.03,"Mốc ""A"", Bắc",Trạm\r\n';
  const { points } = importSpatialPoints(input, 'survey.csv');
  assert.equal(points[0].label, 'Mốc "A", Bắc');
  assert.equal(points[0].category, 'Trạm');
  assert.deepEqual(points[0].lonLat, [105.85, 21.03]);
  assert.throws(() => importSpatialPoints('lon,lat\n,21', 'sample.csv'), /tọa độ/);
  assert.throws(() => importSpatialPoints('lon,lat,label\n105,21,"A', 'sample.csv'), /chưa đóng/);
});

test('GeoJSON xuất điểm và ba lớp, đọc lại được dữ liệu điểm', () => {
  const { points, area } = scenarios[0];
  const result = runGeoAnalysis(points, area);
  const exported = exportSpatialAnalysis(points, result);
  const layers = new Set(exported.features.map(feature => feature.properties.layer).filter(Boolean));
  assert.deepEqual(layers, new Set(['convex-hull', 'delaunay', 'voronoi']));
  for (const polygon of exported.features.filter(feature => feature.geometry.type === 'Polygon')) {
    const [ring] = polygon.geometry.coordinates;
    assert.deepEqual(ring[0], ring.at(-1));
  }
  const imported = importSpatialPoints(JSON.stringify(exported), 'analysis.geojson');
  assert.deepEqual(imported.points.map(({ label, lonLat }) => ({ label, lonLat })),
    points.map(({ label, lonLat }) => ({ label, lonLat })));
  assert.equal(imported.ignored, exported.features.length - points.length);
});

test('GeoJSON giữ đoạn bao lồi của tập điểm thẳng hàng', () => {
  const points = [point('A', 105, 21.02), point('B', 105, 21.03), point('C', 105, 21.04)];
  const result = runGeoAnalysis(points, area);
  const hull = exportSpatialAnalysis(points, result).features.find(feature => feature.properties.layer === 'convex-hull');

  assert.deepEqual(hull?.geometry, { type: 'LineString', coordinates: result.hull });
});

test('Mẫu khảo sát xác định một cạnh Delaunay dài nhất trong lưới', () => {
  const survey = scenarios.find(scenario => scenario.id === 'survey');
  const result = runGeoAnalysis(survey.points, survey.area);

  assert.ok(result.delaunayEdges.includes(result.longestDelaunayEdge));
  assert.ok(result.longestDelaunayEdgeMeters > 0);
});

test('Điểm mới ngoài khung mẫu có ô trong vùng tự động và được báo khi bị cắt', () => {
  const demo = scenarios[0];
  const extra = point('Mốc mới', 105.74, 21.026);
  const points = [...demo.points, extra];

  const automatic = runGeoAnalysis(points, null);
  assert.equal(automatic.voronoiCells.length, points.length);
  assert.ok(automatic.voronoiCells.some(cell => cell.id === extra.id));

  const fixed = runGeoAnalysis(points, demo.area);
  assert.ok(fixed.voronoiCells.every(cell => cell.id !== extra.id));
  assert.match(fixed.warning, /1 ô Voronoi nằm ngoài vùng phân tích/);
});
