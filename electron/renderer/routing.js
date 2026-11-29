// Đồ thị đường đi + Dijkstra/A*, tương đương GeoApp.Core.Routing và OsmRoadNetworkLoader (phần ngoại tuyến).
import { distanceMeters } from './utm.js';

export const ROAD_SPEED_MPS = {
  Motorway: 80.0 / 3.6, Trunk: 60.0 / 3.6, Primary: 50.0 / 3.6, Secondary: 40.0 / 3.6,
  Tertiary: 35.0 / 3.6, Residential: 25.0 / 3.6, Service: 20.0 / 3.6, Unclassified: 25.0 / 3.6,
  Footway: 15.0 / 3.6,
};

const motorHighway = /^(motorway|trunk|primary|secondary|tertiary|residential|living_street|service|unclassified|(motorway|trunk|primary|secondary|tertiary)_link)$/;

export class RoadGraph {
  constructor(crsCode, dataSource = 'OpenStreetMap', hasReliableSpeedData = false) {
    this.crsCode = crsCode;
    this.dataSource = dataSource;
    this.hasReliableSpeedData = hasReliableSpeedData;
    this.nodes = new Map();
    this.adjacency = new Map();
    this.connectedNodes = new Set();
    this.directedEdgeCount = 0;
    this.maxSpeedMps = 1.0;
  }

  addNode(id, lonLat, planar) {
    this.nodes.set(id, { id, lonLat, planar });
    if (!this.adjacency.has(id)) this.adjacency.set(id, []);
  }

  addEdge(id, fromId, toId, distanceMeters, travelSeconds, roadType, isOneWay = false) {
    if (!this.nodes.has(fromId) || !this.nodes.has(toId)) return;
    if (distanceMeters < 0 || travelSeconds < 0) return;
    this.#direct(fromId, { id, toId, distanceMeters, travelSeconds, roadType });
    if (!isOneWay) this.#direct(toId, { id: `${id}_rev`, toId: fromId, distanceMeters, travelSeconds, roadType });
  }

  #direct(fromId, edge) {
    this.adjacency.get(fromId).push(edge);
    this.connectedNodes.add(fromId);
    this.connectedNodes.add(edge.toId);
    this.directedEdgeCount++;
    if (edge.travelSeconds > 1e-6) {
      const speed = edge.distanceMeters / edge.travelSeconds;
      if (speed > this.maxSpeedMps) this.maxSpeedMps = speed;
    }
  }

  outgoing(id) {
    return this.adjacency.get(id) ?? [];
  }

  snapToNearestNode(lonLat, converter) {
    const target = converter.toPoint(lonLat[0], lonLat[1]);
    let best = null;
    let bestSq = Infinity;
    for (const id of this.connectedNodes) {
      const node = this.nodes.get(id);
      const dSq = (node.planar[0] - target[0]) ** 2 + (node.planar[1] - target[1]) ** 2;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = node;
      }
    }
    return best ? { node: best, snapDistance: Math.sqrt(bestSq) } : { node: null, snapDistance: Infinity };
  }
}

function connect(graph, aId, bId, roadType, speedMps) {
  const a = graph.nodes.get(aId);
  const b = graph.nodes.get(bId);
  if (!a || !b) return;
  const dist = distanceMeters(a.planar, b.planar);
  graph.addEdge(`${aId}_${bId}`, aId, bId, dist, dist / speedMps, roadType);
}

// Lưới đường dự phòng ngoại tuyến (giống BuildOfflineFallbackGrid).
export function buildFallbackGrid(area, anchors, converter, gridDivisions = 30) {
  const graph = new RoadGraph(converter.crsCode, 'Lưới đường mô phỏng', false);
  const dLon = (area.maxLon - area.minLon) / gridDivisions;
  const dLat = (area.maxLat - area.minLat) / gridDivisions;
  const ids = [];
  for (let ix = 0; ix <= gridDivisions; ix++) {
    ids[ix] = [];
    for (let iy = 0; iy <= gridDivisions; iy++) {
      const lonLat = [area.minLon + ix * dLon, area.minLat + iy * dLat];
      const id = `fb_${ix}_${iy}`;
      ids[ix][iy] = id;
      graph.addNode(id, lonLat, converter.toPoint(lonLat[0], lonLat[1]));
    }
  }
  const speed = ROAD_SPEED_MPS.Secondary;
  for (let ix = 0; ix <= gridDivisions; ix++) {
    for (let iy = 0; iy <= gridDivisions; iy++) {
      if (ix < gridDivisions) connect(graph, ids[ix][iy], ids[ix + 1][iy], 'Secondary', speed);
      if (iy < gridDivisions) connect(graph, ids[ix][iy], ids[ix][iy + 1], 'Secondary', speed);
    }
  }
  const anchorNodes = anchors.map(anchor => graph.snapToNearestNode(anchor, converter).node);
  anchors.forEach((anchor, index) => {
    const node = anchorNodes[index];
    if (node) {
      const anchorId = `anchor_${index}`;
      graph.addNode(anchorId, anchor, converter.toPoint(anchor[0], anchor[1]));
      connect(graph, anchorId, node.id, 'Service', ROAD_SPEED_MPS.Service);
    }
  });
  return graph;
}

const edgeCost = (edge, criterion) =>
  criterion === 'FastestRoute' ? edge.travelSeconds : edge.distanceMeters;

function reconstruct(cameFrom, current) {
  const nodeIds = [current];
  let totalDistanceMeters = 0;
  let estimatedDurationSeconds = 0;
  while (cameFrom.has(current)) {
    const { fromId, edge } = cameFrom.get(current);
    totalDistanceMeters += edge.distanceMeters;
    estimatedDurationSeconds += edge.travelSeconds;
    current = fromId;
    nodeIds.push(current);
  }
  return { nodeIds: nodeIds.reverse(), totalDistanceMeters, estimatedDurationSeconds };
}

// Dijkstra một nguồn -> nhiều đích (giống FindShortestPathsToTargets).
export function dijkstraToTargets(graph, startId, targetIds, criterion = 'ShortestDistance') {
  const start = performance.now();
  const targets = new Set(targetIds);
  const dist = new Map([[startId, 0]]);
  const cameFrom = new Map();
  const done = new Set();
  const results = new Map();
  let visited = 0;
  // Hàng đợi ưu tiên đơn giản bằng mảng (đồ thị nhỏ vừa phải)
  const queue = [{ id: startId, cost: 0 }];
  while (queue.length && targets.size) {
    let bestIdx = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].cost < queue[bestIdx].cost) bestIdx = i;
    const { id, cost } = queue.splice(bestIdx, 1)[0];
    if (done.has(id)) continue;
    done.add(id);
    visited++;
    if (targets.delete(id)) {
      results.set(id, {
        found: true, ...reconstruct(cameFrom, id), visitedNodeCount: visited,
        elapsedMs: performance.now() - start,
      });
      if (!targets.size) break;
    }
    for (const edge of graph.outgoing(id)) {
      if (done.has(edge.toId)) continue;
      const next = cost + edgeCost(edge, criterion);
      if (next < (dist.get(edge.toId) ?? Infinity)) {
        dist.set(edge.toId, next);
        cameFrom.set(edge.toId, { fromId: id, edge });
        queue.push({ id: edge.toId, cost: next });
      }
    }
  }
  return { results, elapsedMs: performance.now() - start };
}

// A* một nguồn -> một đích, heuristic là khoảng cách Euclid trên mặt phẳng mét.
export function aStar(graph, startId, goalId, criterion = 'ShortestDistance') {
  const start = performance.now();
  const goal = graph.nodes.get(goalId);
  const startNode = graph.nodes.get(startId);
  if (!goal || !startNode) {
    return { found: false, nodeIds: [], totalDistanceMeters: 0, estimatedDurationSeconds: 0, visitedNodeCount: 0, elapsedMs: 0 };
  }
  const heuristic = id => {
    const node = graph.nodes.get(id);
    const d = distanceMeters(node.planar, goal.planar);
    return criterion === 'FastestRoute' ? d / graph.maxSpeedMps : d;
  };
  const gScore = new Map([[startId, 0]]);
  const cameFrom = new Map();
  const done = new Set();
  const open = [{ id: startId, f: heuristic(startId) }];
  let visited = 0;
  while (open.length) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bestIdx].f) bestIdx = i;
    const { id } = open.splice(bestIdx, 1)[0];
    if (done.has(id)) continue;
    done.add(id);
    visited++;
    if (id === goalId) {
      return {
        found: true, ...reconstruct(cameFrom, id), visitedNodeCount: visited,
        elapsedMs: performance.now() - start,
      };
    }
    const g = gScore.get(id);
    for (const edge of graph.outgoing(id)) {
      if (done.has(edge.toId)) continue;
      const next = g + edgeCost(edge, criterion);
      if (next < (gScore.get(edge.toId) ?? Infinity)) {
        gScore.set(edge.toId, next);
        cameFrom.set(edge.toId, { fromId: id, edge });
        open.push({ id: edge.toId, f: next + heuristic(edge.toId) });
      }
    }
  }
  return { found: false, nodeIds: [], totalDistanceMeters: 0, estimatedDurationSeconds: 0, visitedNodeCount: visited, elapsedMs: performance.now() - start };
}

function parseMaxSpeed(value) {
  const match = /^(\d+(?:\.\d+)?)\s*(km\/h|mph)?$/i.exec(String(value ?? '').trim());
  const speed = Number(match?.[1]);
  if (!(speed > 0) || !Number.isFinite(speed)) return null;
  return speed * (match[2]?.toLowerCase() === 'mph' ? 1.609344 : 1) / 3.6;
}

export async function fetchOverpassRoads(area, converter, fetchImpl = fetch, signal) {
  const timeout = AbortSignal.timeout(30_000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const query = `[out:json][timeout:25];way["highway"~"${motorHighway.source}"](` +
    `${area.minLat},${area.minLon},${area.maxLat},${area.maxLon});out body;>;out skel qt;`;
  const response = await fetchImpl('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ data: query }).toString(),
    signal: requestSignal,
  });
  if (!response.ok) throw new Error(`Overpass trả về ${response.status}`);
  return buildOsmRoadGraph(await response.json(), converter, 'OpenStreetMap (Overpass)');
}

export function buildOsmRoadGraph(json, converter, dataSource) {
  if (json.remark) throw new Error('Dữ liệu OSM chưa hoàn chỉnh.');
  const graph = new RoadGraph(converter.crsCode, dataSource);
  const nodeById = new Map();
  for (const el of json.elements ?? []) {
    if (el.type === 'node') {
      nodeById.set(el.id, el);
    }
  }
  for (const el of json.elements ?? []) {
    if (el.type !== 'way' || !Array.isArray(el.nodes)) continue;
    const tags = el.tags ?? {};
    if (!motorHighway.test(tags.highway)) continue;
    const access = tags.motorcar ?? tags.motor_vehicle ?? tags.vehicle ?? tags.access;
    if (['no', 'private', 'destination', 'customers', 'delivery', 'agricultural', 'forestry'].includes(access)) continue;
    const type = tags.highway.split('_')[0];
    const maxSpeed = parseMaxSpeed(tags.maxspeed);
    const speed = maxSpeed ?? ROAD_SPEED_MPS[type.charAt(0).toUpperCase() + type.slice(1)] ?? ROAD_SPEED_MPS.Unclassified;
    const direction = tags['oneway:motorcar'] ?? tags['oneway:motor_vehicle'] ?? tags.oneway;
    const reverse = direction === '-1';
    const oneWay = reverse || ['yes', '1', 'true'].includes(direction) ||
      (direction == null && (tags.junction === 'roundabout' || type === 'motorway'));
    for (let i = 1; i < el.nodes.length; i++) {
      const fromId = el.nodes[reverse ? i : i - 1];
      const toId = el.nodes[reverse ? i - 1 : i];
      for (const id of [fromId, toId]) {
        const node = nodeById.get(id);
        if (node && !graph.nodes.has(`n${id}`)) {
          graph.addNode(`n${id}`, [node.lon, node.lat], converter.toPoint(node.lon, node.lat));
        }
      }
      const from = `n${fromId}`;
      const to = `n${toId}`;
      const a = graph.nodes.get(from);
      const b = graph.nodes.get(to);
      if (!a || !b) continue;
      const dist = distanceMeters(a.planar, b.planar);
      graph.addEdge(`w${el.id}_${i}`, from, to, dist, dist / speed, type, oneWay);
    }
  }
  return graph;
}
