// Danh mục chuyên khoa + lọc bệnh viện + điều phối Smart Hospital Finder (tương đương GeoApp.Core.Hospitals + HospitalFinderService).
import { UtmConverter, distanceMeters } from './utm.js';
import { hullOf, clipCell } from './geometry.js';
import { buildFallbackGrid, buildOsmRoadGraph, fetchOverpassRoads, dijkstraToTargets, aStar, ROAD_SPEED_MPS } from './routing.js';

// Vùng phủ dữ liệu Hà Nội đi kèm, dùng cùng giới hạn với HospitalFinderService.
const inHanoiCoverage = ([lon, lat]) => lon >= 105.78 && lon <= 105.87 && lat >= 20.99 && lat <= 21.06;
const hasRoads = graph => graph.nodes.size >= 10 && graph.directedEdgeCount >= 10;

export const specialties = [
  { id: 'emergency_general', name: 'Cấp cứu đa khoa', category: 'Cấp cứu' },
  { id: 'emergency_trauma', name: 'Cấp cứu chấn thương', category: 'Cấp cứu' },
  { id: 'emergency_cardiac', name: 'Cấp cứu tim mạch', category: 'Cấp cứu' },
  { id: 'emergency_neuro', name: 'Cấp cứu thần kinh', category: 'Cấp cứu' },
  { id: 'emergency_obgyn', name: 'Cấp cứu sản khoa', category: 'Cấp cứu' },
  { id: 'emergency_pediatric', name: 'Cấp cứu nhi khoa', category: 'Cấp cứu' },
  { id: 'burn_care', name: 'Điều trị bỏng', category: 'Cấp cứu' },
  { id: 'cardiology', name: 'Tim mạch', category: 'Tim mạch & Thần kinh' },
  { id: 'interventional_cardiology', name: 'Can thiệp tim mạch', category: 'Tim mạch & Thần kinh' },
  { id: 'neurology', name: 'Thần kinh', category: 'Tim mạch & Thần kinh' },
  { id: 'stroke', name: 'Đột quỵ', category: 'Tim mạch & Thần kinh' },
  { id: 'pediatrics', name: 'Nhi khoa', category: 'Khác' },
  { id: 'obgyn', name: 'Sản phụ khoa', category: 'Khác' },
  { id: 'orthopedics', name: 'Chấn thương chỉnh hình', category: 'Khác' },
  { id: 'ophthalmology', name: 'Mắt', category: 'Khác' },
  { id: 'ent', name: 'Tai Mũi Họng', category: 'Khác' },
  { id: 'oncology', name: 'Ung bướu', category: 'Khác' },
  { id: 'nephrology_dialysis', name: 'Thận – Lọc máu', category: 'Khác' },
  { id: 'dermatology', name: 'Da liễu', category: 'Khác' },
  { id: 'gastroenterology', name: 'Tiêu hóa', category: 'Khác' },
  { id: 'respiratory', name: 'Hô hấp', category: 'Khác' },
  { id: 'psychiatry', name: 'Tâm thần', category: 'Khác' },
  { id: 'rehabilitation', name: 'Phục hồi chức năng', category: 'Khác' },
];

export function evaluateHospital(hospital, query) {
  const findSpec = id => hospital.specialties?.find(s => s.specialtyId === id) ?? null;
  const matchedReq = [];
  const matchedPref = [];
  const unverified = [];
  const missingReq = [];
  for (const id of query.requiredSpecialtyIds) {
    const hs = findSpec(id);
    if (hs) {
      if (hs.verificationStatus === 'Unverified') unverified.push(id);
      if (query.requireEmergencyCapability && hs.hasEmergencyCapability === false) missingReq.push(id);
      else matchedReq.push(id);
    } else {
      missingReq.push(id);
    }
  }
  for (const id of query.preferredSpecialtyIds) {
    const hs = findSpec(id);
    if (hs) {
      matchedPref.push(id);
      if (hs.verificationStatus === 'Unverified' && !unverified.includes(id)) unverified.push(id);
    }
  }
  const servicesSatisfied = (query.requiredServiceNames ?? []).every(req =>
    (hospital.services ?? []).some(s => s.toLowerCase().includes(req.toLowerCase())));
  const ec = hospital.emergencyCapability ?? {};
  const emergencyVerified = ec.hasEmergencyRoom === true && ec.verificationStatus !== 'Unverified';
  const emergencyExplicitlyFalse = ec.hasEmergencyRoom === false;
  const emergencySatisfied = !query.requireEmergencyCapability
    || emergencyVerified
    || (query.includeUnverifiedInEmergencyFallback && !emergencyExplicitlyFalse);
  const specialtySatisfied = query.requiredSpecialtyIds.length === 0
    || (query.filterMode === 'And' ? missingReq.length === 0 : matchedReq.length > 0);
  const isEligible = specialtySatisfied && servicesSatisfied && emergencySatisfied;
  const relevanceScore = matchedReq.length * 10 + matchedPref.length * 3 + (emergencyVerified ? 5 : 0) - unverified.length;
  return { hospital, isEligible, matchedReq, matchedPref, unverified, missingReq, emergencyVerified, relevanceScore };
}

export function filterHospitals(hospitals, query) {
  return hospitals
    .map(h => evaluateHospital(h, query))
    .filter(m => m.isEligible)
    .sort((a, b) => b.relevanceScore - a.relevanceScore || a.unverified.length - b.unverified.length);
}

function buildVoronoiCells(sites, userPlanar, converter) {
  try {
    const distinctSites = [];
    for (const site of sites) {
      if (!distinctSites.some(other => distanceMeters(other.planar, site.planar) <= 0.01)) {
        distinctSites.push(site);
      }
    }
    const planarSites = distinctSites.map(s => s.planar);
    const allPts = [...planarSites, userPlanar];
    const xs = allPts.map(p => p[0]);
    const ys = allPts.map(p => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const margin = Math.max(Math.hypot(maxX - minX, maxY - minY) * 0.25, 1000.0);
    const boundary = [
      [minX - margin, minY - margin], [maxX + margin, minY - margin],
      [maxX + margin, maxY + margin], [minX - margin, maxY + margin],
    ];
    return planarSites.map((site, index) => {
      let polygon = boundary;
      for (let i = 0; i < planarSites.length && polygon.length; i++) {
        if (i !== index) polygon = clipCell(polygon, site, planarSites[i]);
      }
      if (polygon.length < 3) return null;
      return {
        hospitalId: distinctSites[index].match.hospital.id,
        hospitalName: distinctSites[index].match.hospital.name,
        containsUser: index === 0,
        polygon: polygon.map(p => converter.toGeographic(p[0], p[1])),
      };
    }).filter(Boolean);
  } catch {
    return [];
  }
}

// Luồng Smart Hospital Finder đầy đủ (ngoại tuyến hoặc Overpass).
export async function searchHospitals({
  userLon, userLat, hospitals, query,
  criterion = 'ShortestDistance', preferredAlgorithm = 'A*',
  useOverpass = false, fetchImpl = fetch, loadLocalRoads, signal,
}) {
  signal?.throwIfAborted();
  const user = [userLon, userLat];
  const converter = UtmConverter.forRegion(userLon, userLat);
  const userPlanar = converter.toPoint(userLon, userLat);
  const eligible = filterHospitals(hospitals, query);
  if (!eligible.length) {
    return {
      crsCode: converter.crsCode, totalHospitalsEvaluated: hospitals.length, eligibleCount: 0,
      roadCandidateCount: 0, topHospitals: [], voronoiCells: [], roadEdgesSample: [],
      roadDataSource: null, hasReliableSpeedData: false, usesFallbackGrid: false, roadNodeCount: 0, roadEdgeCount: 0,
      nearestStraightLine: null, nearestStraightLineMeters: null, optimalByRoad: null,
      notice: 'Không tìm thấy bệnh viện nào đáp ứng đầy đủ các tiêu chí bắt buộc. Hãy thử nới lỏng điều kiện lọc.',
    };
  }
  const withEuclid = eligible
    .map(match => {
      const planar = converter.toPoint(match.hospital.longitude, match.hospital.latitude);
      return { match, planar, euclidMeters: distanceMeters(userPlanar, planar) };
    })
    .sort((a, b) => a.euclidMeters - b.euclidMeters);
  const nearest = withEuclid[0];
  const voronoiCells = buildVoronoiCells(withEuclid, userPlanar, converter);
  const candidates = withEuclid.slice(0, 15);

  const allCoords = [...candidates.map(c => [c.match.hospital.longitude, c.match.hospital.latitude]), user];
  const pad = 0.015;
  const area = {
    minLon: Math.min(...allCoords.map(c => c[0])) - pad,
    minLat: Math.min(...allCoords.map(c => c[1])) - pad,
    maxLon: Math.max(...allCoords.map(c => c[0])) + pad,
    maxLat: Math.max(...allCoords.map(c => c[1])) + pad,
  };

  let graph;
  let notice = null;
  if (useOverpass) {
    try {
      const downloaded = await fetchOverpassRoads(area, converter, fetchImpl, signal);
      signal?.throwIfAborted();
      if (hasRoads(downloaded)) graph = downloaded;
      else notice = 'Overpass trả về quá ít dữ liệu đường.';
    } catch {
      signal?.throwIfAborted();
      notice = 'Không tải được mạng đường từ Overpass.';
    }
  }
  if (!graph && loadLocalRoads && allCoords.every(inHanoiCoverage)) {
    try {
      const local = await loadLocalRoads(signal);
      signal?.throwIfAborted();
      const bundled = buildOsmRoadGraph(local, converter, 'OpenStreetMap Hà Nội (dữ liệu đi kèm)');
      if (hasRoads(bundled)) graph = bundled;
    } catch {
      signal?.throwIfAborted();
    }
  }
  const usesFallbackGrid = !graph;
  if (usesFallbackGrid) {
    graph = buildFallbackGrid(area, allCoords, converter, 30);
    notice = [notice, 'Tuyến nét đứt chạy trên lưới mô phỏng và có thể lệch khỏi đường thực tế.',
      !useOverpass && 'Bật Overpass để thử tải mạng đường OSM.'].filter(Boolean).join(' ');
  }

  const { node: userNode, snapDistance: userSnap } = graph.snapToNearestNode(user, converter);
  const candidateNodes = new Map();
  const targetIds = new Set();
  for (const cand of candidates) {
    const hospital = [cand.match.hospital.longitude, cand.match.hospital.latitude];
    const { node, snapDistance } = graph.snapToNearestNode(hospital, converter);
    candidateNodes.set(cand.match.hospital.id, { ...cand, node, snapDist: snapDistance });
    if (node) targetIds.add(node.id);
  }

  const { results: dijkstraPaths } = userNode
    ? dijkstraToTargets(graph, userNode.id, targetIds, criterion)
    : { results: new Map() };

  const ranked = candidates.map(cand => {
    const info = candidateNodes.get(cand.match.hospital.id);
    const dijRes = info.node ? dijkstraPaths.get(info.node.id) : null;
    if (!userNode || !info.node || !dijRes?.found) {
      return {
        match: info.match, straightLineMeters: info.euclidMeters, roadMeters: null, durationSeconds: null,
        isNearestStraightLine: info.match.hospital.id === nearest.match.hospital.id,
        isOptimalByRoad: false, route: [], accessLinks: [], dijkstraVisited: null, aStarVisited: null, dijkstraMs: null, aStarMs: null,
      };
    }
    const aRes = aStar(graph, userNode.id, info.node.id, criterion);
    const chosen = preferredAlgorithm === 'A*' && aRes.found ? aRes : dijRes;
    const snapTotal = userSnap + info.snapDist;
    const roadMeters = chosen.totalDistanceMeters + snapTotal;
    const durationSeconds = chosen.estimatedDurationSeconds + snapTotal / ROAD_SPEED_MPS.Service;
    const route = chosen.nodeIds.map(id => graph.nodes.get(id).lonLat);
    const hospital = [info.match.hospital.longitude, info.match.hospital.latitude];
    const accessLinks = [[user, route[0]], [route.at(-1), hospital]]
      .filter(([[lon1, lat1], [lon2, lat2]]) => lon1 !== lon2 || lat1 !== lat2);
    return {
      match: info.match, straightLineMeters: info.euclidMeters, roadMeters, durationSeconds,
      isNearestStraightLine: info.match.hospital.id === nearest.match.hospital.id,
      isOptimalByRoad: false, route, accessLinks,
      dijkstraVisited: dijRes.visitedNodeCount, aStarVisited: aRes.found ? aRes.visitedNodeCount : null,
      dijkstraMs: dijRes.elapsedMs, aStarMs: aRes.found ? aRes.elapsedMs : null,
    };
  });

  const top = ranked
    .sort((a, b) => (a.roadMeters === null ? 1 : 0) - (b.roadMeters === null ? 1 : 0)
      || (criterion === 'ShortestDistance'
        ? (a.roadMeters ?? Infinity) - (b.roadMeters ?? Infinity)
        : (a.durationSeconds ?? Infinity) - (b.durationSeconds ?? Infinity))
      || a.straightLineMeters - b.straightLineMeters)
    .slice(0, 3)
    .map((r, index) => ({ ...r, rank: index + 1, isOptimalByRoad: index === 0 && r.roadMeters !== null }));

  const edgeSample = [];
  const sampledPairs = new Set();
  outer: for (const node of graph.nodes.values()) {
    for (const edge of graph.outgoing(node.id)) {
      const pair = [node.id, edge.toId].sort().join('|');
      if (!sampledPairs.has(pair)) {
        sampledPairs.add(pair);
        edgeSample.push([node.lonLat, graph.nodes.get(edge.toId).lonLat]);
        if (edgeSample.length >= 1500) break outer;
      }
    }
  }

  return {
    crsCode: converter.crsCode,
    roadDataSource: graph.dataSource,
    hasReliableSpeedData: graph.hasReliableSpeedData,
    usesFallbackGrid,
    totalHospitalsEvaluated: hospitals.length,
    eligibleCount: eligible.length,
    roadCandidateCount: candidates.length,
    nearestStraightLine: nearest.match,
    nearestStraightLineMeters: nearest.euclidMeters,
    optimalByRoad: top.find(r => r.isOptimalByRoad) ?? null,
    topHospitals: top,
    voronoiCells,
    roadEdgesSample: edgeSample,
    roadNodeCount: graph.nodes.size,
    roadEdgeCount: graph.directedEdgeCount,
    notice,
  };
}

export { hullOf };
