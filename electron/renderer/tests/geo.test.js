import test from 'node:test';
import assert from 'node:assert/strict';
import { UtmConverter, determineUtmZone } from '../utm.js';
import { RoadGraph, buildFallbackGrid, dijkstraToTargets, aStar, fetchOverpassRoads } from '../routing.js';
import { filterHospitals, searchHospitals } from '../hospitals.js';
import { runGeoAnalysis, clipToBox, sampleHanoiPoints } from '../mapAnalysis.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const hospitals = JSON.parse(readFileSync(join(here, '../../../data/hospitals/vietnam_hospitals.json'), 'utf8'));
const osmHospitals = JSON.parse(readFileSync(join(here, '../../../data/hospitals/hanoi_osm_hospitals.json'), 'utf8'));
const emptyQuery = { requiredSpecialtyIds: [], preferredSpecialtyIds: [], requiredServiceNames: [], filterMode: 'And' };

test('UTM: múi chiếu và vòng lặp thuận-nghịch', () => {
  assert.equal(determineUtmZone(105.85, 21.03), 48);
  const conv = UtmConverter.forRegion(105.85, 21.03);
  assert.equal(conv.crsCode, 'EPSG:32648');
  const [e, n] = conv.toPoint(105.8342, 21.0278);
  const [lon, lat] = conv.toGeographic(e, n);
  assert.ok(Math.abs(lon - 105.8342) < 1e-8, `lon ${lon}`);
  assert.ok(Math.abs(lat - 21.0278) < 1e-8, `lat ${lat}`);
});

test('UTM: nửa cầu Nam cộng false northing', () => {
  const conv = UtmConverter.forRegion(151.2, -33.86);
  assert.equal(conv.crsCode, 'EPSG:32756');
  const [lon, lat] = conv.toGeographic(...conv.toPoint(151.2, -33.86));
  assert.ok(Math.abs(lon - 151.2) < 1e-8 && Math.abs(lat + 33.86) < 1e-8);
});

test('Lưới dự phòng + Dijkstra/A* tìm được đường đi', () => {
  const conv = UtmConverter.forRegion(105.85, 21.03);
  const area = { minLon: 105.83, minLat: 21.02, maxLon: 105.87, maxLat: 21.05 };
  const anchors = [[105.8342, 21.0278], [105.86, 21.04]];
  const graph = buildFallbackGrid(area, anchors, conv, 10);
  assert.ok(graph.nodes.size > 100);
  const { node: from } = graph.snapToNearestNode(anchors[0], conv);
  const { node: to } = graph.snapToNearestNode(anchors[1], conv);
  const { results } = dijkstraToTargets(graph, from.id, new Set([to.id]), 'ShortestDistance');
  const res = results.get(to.id);
  assert.ok(res?.found);
  assert.ok(res.totalDistanceMeters > 0);
  assert.ok(res.nodeIds.length >= 2);
  const a = aStar(graph, from.id, to.id, 'ShortestDistance');
  assert.ok(a.found);
  assert.ok(Math.abs(a.totalDistanceMeters - res.totalDistanceMeters) < 1e-6 * res.totalDistanceMeters + 1e-6);
});

test('Dijkstra và A* tính chi phí của đúng cạnh được chọn giữa cùng hai nút', () => {
  const graph = new RoadGraph('Test');
  graph.addNode('a', [0, 0], [0, 0]);
  graph.addNode('b', [1, 0], [1, 0]);
  graph.addEdge('short', 'a', 'b', 1, 100, 'Service', true);
  graph.addEdge('fast', 'a', 'b', 2, 10, 'Primary', true);

  for (const [criterion, meters, seconds] of [['ShortestDistance', 1, 100], ['FastestRoute', 2, 10]]) {
    const dijkstra = dijkstraToTargets(graph, 'a', ['b'], criterion).results.get('b');
    const astar = aStar(graph, 'a', 'b', criterion);
    for (const result of [dijkstra, astar]) {
      assert.deepEqual(result.nodeIds, ['a', 'b']);
      assert.equal(result.totalDistanceMeters, meters);
      assert.equal(result.estimatedDurationSeconds, seconds);
    }
  }
});

test('Overpass giữ chiều đường, loại đường hạn chế và dùng maxspeed khi có', async () => {
  const converter = UtmConverter.forRegion(105.85, 21.03);
  const area = { minLon: 105.83, minLat: 21.02, maxLon: 105.87, maxLat: 21.05 };
  const nodes = Array.from({ length: 5 }, (_, index) => ({
    type: 'node', id: index + 1, lon: 105.85 + index * 0.001, lat: 21.03,
  }));
  const ways = [
    { type: 'way', id: 11, nodes: [1, 2], tags: { highway: 'primary_link', oneway: '-1', maxspeed: '30 mph' } },
    { type: 'way', id: 12, nodes: [2, 3], tags: { highway: 'service', access: 'private' } },
    { type: 'way', id: 13, nodes: [3, 4], tags: { highway: 'residential', motor_vehicle: 'no' } },
    { type: 'way', id: 14, nodes: [2, 4], tags: { highway: 'secondary', junction: 'roundabout' } },
    { type: 'way', id: 15, nodes: [4, 5], tags: { highway: 'residential', junction: 'roundabout', oneway: 'no' } },
  ];
  const graph = await fetchOverpassRoads(area, converter, async () => ({
    ok: true, json: async () => ({ elements: [...nodes, ...ways] }),
  }));

  assert.deepEqual(graph.outgoing('n1'), []);
  assert.deepEqual(graph.outgoing('n2').map(edge => edge.toId), ['n1', 'n4']);
  assert.deepEqual(graph.outgoing('n4').map(edge => edge.toId), ['n5']);
  assert.deepEqual(graph.outgoing('n5').map(edge => edge.toId), ['n4']);
  assert.equal(graph.nodes.has('n3'), false);
  const [reverse] = graph.outgoing('n2');
  assert.ok(Math.abs(reverse.distanceMeters / reverse.travelSeconds - 30 * 1.609344 / 3.6) < 1e-9);
  assert.equal(graph.hasReliableSpeedData, false);
  assert.equal(graph.snapToNearestNode([nodes[0].lon, nodes[0].lat], converter).node.id, 'n1');
});

test('Lọc bệnh viện theo chuyên khoa + cấp cứu', () => {
  const query = {
    requiredSpecialtyIds: ['cardiology'], preferredSpecialtyIds: [], requiredServiceNames: [],
    requireEmergencyCapability: true, includeUnverifiedInEmergencyFallback: true, filterMode: 'And',
  };
  const eligible = filterHospitals(hospitals, query);
  assert.ok(eligible.length > 0);
  assert.ok(eligible.every(m => m.isEligible));
  const bachMai = eligible.find(m => m.hospital.id === 'hn-bach-mai');
  assert.ok(bachMai, 'Bạch Mai phải có chuyên khoa tim mạch');
});

test('Smart Hospital Finder (ngoại tuyến) trả về top 3 có tuyến đường', async () => {
  const summary = await searchHospitals({
    userLon: 105.8342, userLat: 21.0278, hospitals,
    query: {
      requiredSpecialtyIds: ['emergency_general'], preferredSpecialtyIds: [], requiredServiceNames: [],
      requireEmergencyCapability: false, includeUnverifiedInEmergencyFallback: true, filterMode: 'And',
    },
    criterion: 'ShortestDistance', preferredAlgorithm: 'A*', useOverpass: false,
  });
  assert.ok(summary.eligibleCount > 0);
  assert.ok(summary.topHospitals.length > 0);
  assert.ok(summary.optimalByRoad);
  assert.ok(summary.optimalByRoad.roadMeters > 0);
  assert.ok(summary.optimalByRoad.route.length >= 2);
  assert.equal(summary.usesFallbackGrid, true);
  assert.match(summary.crsCode, /^EPSG:326\d\d$/);
});

test('Dùng đường Hà Nội đi kèm và tách đoạn nối ngoài mạng OSM', async () => {
  const user = [105.8342, 21.0278];
  const localRoads = JSON.parse(readFileSync(join(here, '../../../data/roads/hanoi_roads.json'), 'utf8'));
  const summary = await searchHospitals({
    userLon: user[0], userLat: user[1], hospitals, query: emptyQuery,
    loadLocalRoads: async () => localRoads,
  });

  assert.equal(summary.roadDataSource, 'OpenStreetMap Hà Nội (dữ liệu đi kèm)');
  assert.equal(summary.usesFallbackGrid, false);
  const { route, accessLinks, match } = summary.optimalByRoad;
  const roadNodes = new Set(localRoads.elements.filter(element => element.type === 'node')
    .map(({ lon, lat }) => `${lon},${lat}`));
  assert.ok(route.length > 1 && route.every(point => roadNodes.has(point.join(','))));
  assert.deepEqual(accessLinks, [[user, route[0]], [route.at(-1), [match.hospital.longitude, match.hospital.latitude]]]);
});

test('Các bệnh viện OSM có ghim và dùng được trong tìm tuyến theo vị trí', async () => {
  const all = [...hospitals, ...osmHospitals];
  assert.equal(new Set(all.map(hospital => hospital.id)).size, all.length);
  assert.ok(osmHospitals.length >= 40);
  for (const hospital of osmHospitals) {
    assert.ok(hospital.longitude >= 105.78 && hospital.longitude <= 105.87);
    assert.ok(hospital.latitude >= 20.99 && hospital.latitude <= 21.06);
    assert.equal(hospital.verificationStatus, 'Unverified');
    assert.equal(hospital.emergencyCapability, undefined);
  }
  const localRoads = JSON.parse(readFileSync(join(here, '../../../data/roads/hanoi_roads.json'), 'utf8'));
  const summary = await searchHospitals({
    userLon: 105.849, userLat: 21.013, hospitals: all, query: emptyQuery,
    loadLocalRoads: async () => localRoads,
  });
  assert.equal(summary.eligibleCount, all.length);
  assert.equal(summary.usesFallbackGrid, false);
  assert.ok(summary.topHospitals.some(result => result.match.hospital.id.startsWith('osm-') && result.route.length > 1));
});

test('Ngoài vùng đường Hà Nội, tìm kiếm báo rõ tuyến dùng lưới mô phỏng', async () => {
  let localLoadCount = 0;
  const summary = await searchHospitals({
    userLon: 105.75, userLat: 21.0278, hospitals, query: emptyQuery,
    loadLocalRoads: async () => { localLoadCount++; },
  });

  assert.equal(localLoadCount, 0);
  assert.equal(summary.usesFallbackGrid, true);
  assert.match(summary.notice, /lưới mô phỏng/);
});

test('Overpass lỗi thì dùng mạng đường Hà Nội đi kèm nếu có vùng phủ', async () => {
  const localRoads = JSON.parse(readFileSync(join(here, '../../../data/roads/hanoi_roads.json'), 'utf8'));
  const summary = await searchHospitals({
    userLon: 105.8342, userLat: 21.0278, hospitals, query: emptyQuery, useOverpass: true,
    fetchImpl: async () => ({ ok: false, status: 503 }),
    loadLocalRoads: async () => localRoads,
  });

  assert.equal(summary.roadDataSource, 'OpenStreetMap Hà Nội (dữ liệu đi kèm)');
  assert.ok(summary.optimalByRoad);
  assert.match(summary.notice, /Không tải được mạng đường từ Overpass/);
});

test('Smart Hospital Finder trả về các danh sách rỗng khi bộ lọc loại hết bệnh viện', async () => {
  const summary = await searchHospitals({
    userLon: 105.8342, userLat: 21.0278, hospitals,
    query: { ...emptyQuery, requiredSpecialtyIds: ['missing-specialty'] },
  });
  assert.equal(summary.eligibleCount, 0);
  assert.deepEqual(summary.topHospitals, []);
  assert.deepEqual(summary.voronoiCells, []);
  assert.deepEqual(summary.roadEdgesSample, []);
  assert.match(summary.notice, /Không tìm thấy/);
});

test('Voronoi bệnh viện hiển thị ổn định khi chuyên khoa chỉ còn một hoặc hai cơ sở', async () => {
  for (const [specialty, count] of [['emergency_neuro', 1], ['stroke', 2]]) {
    const summary = await searchHospitals({
      userLon: 105.8342, userLat: 21.0278, hospitals,
      query: { ...emptyQuery, requiredSpecialtyIds: [specialty], requireEmergencyCapability: true },
    });
    assert.equal(summary.eligibleCount, count);
    assert.equal(summary.voronoiCells.length, count);
    assert.equal(summary.voronoiCells.filter(cell => cell.containsUser).length, 1);
    assert.equal(summary.voronoiCells.find(cell => cell.containsUser).hospitalId,
      summary.nearestStraightLine.hospital.id);
  }
});

test('Hủy tìm bệnh viện trong khi tải Overpass kết thúc yêu cầu', async () => {
  const controller = new AbortController();
  const result = searchHospitals({
    userLon: 105.8342, userLat: 21.0278, hospitals, query: emptyQuery,
    useOverpass: true, signal: controller.signal,
    fetchImpl: (_, { signal }) => new Promise((resolve, reject) => {
      signal.throwIfAborted();
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
  });
  controller.abort();
  await assert.rejects(result, { name: 'AbortError' });
});

test('Phân tích bản đồ: hull/Delaunay/Voronoi trên điểm mẫu Hà Nội', () => {
  const result = runGeoAnalysis(sampleHanoiPoints, null, { hull: true, delaunay: true, voronoi: true });
  assert.equal(result.uniqueCount, 9);
  assert.ok(result.hull.length >= 4 && result.hull.length < 9, `hull ${result.hull.length} đỉnh`);
  assert.ok(result.delaunayTriangleCount > 0);
  assert.equal(result.voronoiCells.length, 9);
  assert.ok(result.totalVoronoiAreaSquareMeters > 0);
  assert.ok(result.hullAreaSquareMeters > result.totalVoronoiAreaSquareMeters * 0 || result.hullAreaSquareMeters > 0);
});

test('clipToBox cắt đa giác đúng biên', () => {
  const box = { minX: 0, minY: 0, maxX: 10, maxY: 10 };
  const clipped = clipToBox([[-5, 5], [5, 15], [15, 5]], box);
  assert.ok(clipped.length >= 3);
  assert.ok(clipped.every(([x, y]) => x >= -1e-9 && x <= 10 + 1e-9 && y >= -1e-9 && y <= 10 + 1e-9));
});

test('Phân tích bản đồ chỉ trả về một bản sao của cạnh Delaunay chung', () => {
  const points = [[105.85, 21.02], [105.86, 21.02], [105.86, 21.03], [105.85, 21.03]]
    .map(lonLat => ({ lonLat }));
  const result = runGeoAnalysis(points, null, { hull: false, voronoi: false });
  const uniqueEdges = new Set(result.delaunayEdges.map(edge => edge.map(String).sort().join('|')));
  assert.equal(result.delaunayTriangleCount, 2);
  assert.equal(result.delaunayEdges.length, 5);
  assert.equal(uniqueEdges.size, 5);
});
