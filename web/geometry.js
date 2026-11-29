import { Delaunay } from 'd3-delaunay';

export const presets = [
  { id: 'uniform', label: 'Phân bố đều', count: 50 },
  { id: 'dense', label: 'Phân bố đều', count: 500 },
  { id: 'clusters', label: 'Phân cụm', count: 200 },
  { id: 'circle', label: 'Đường tròn', count: 120 },
  { id: 'grid', label: 'Lưới', count: 100 },
  { id: 'line', label: 'Thẳng hàng', count: 30 },
];

export const algorithms = ['Bao lồi', 'Delaunay', 'Voronoi đối ngẫu', 'Voronoi nửa mặt phẳng'];
export const plotBounds = [-37, -3, 137, 103];

export function generatePoints({ id, count }, seed) {
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return Array.from({ length: count }, (_, index) => {
    const ratio = index / (count - 1);
    switch (id) {
      case 'line': return [10 + ratio * 80, 18 + ratio * 64];
      case 'circle': {
        const angle = index * 2 * Math.PI / count;
        return [50 + 39 * Math.cos(angle), 50 + 39 * Math.sin(angle)];
      }
      case 'grid': return [14 + (index % 10) * 8, 14 + Math.floor(index / 10) * 8];
      case 'clusters': {
        const [x, y] = [[27, 67], [66, 72], [58, 27]][index % 3];
        return [x + (random() + random() - 1) * 22, y + (random() + random() - 1) * 22];
      }
      default: return [8 + random() * 84, 8 + random() * 84];
    }
  });
}

export function hullOf(points, trace) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .filter((p, i, all) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
  if (sorted.length < 2) return sorted;

  const half = (ordered, side) => {
    const result = [];
    for (const p of ordered) {
      while (result.length >= 2) {
        const [ax, ay] = result.at(-2);
        const [bx, by] = result.at(-1);
        const turn = (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax);
        const triple = trace ? [...result.slice(-2), p] : undefined;
        if (turn > 1e-9) {
          trace?.({ side, stack: [...result], point: p, triple, turn, action: 'keep' });
          break;
        }
        result.pop();
        trace?.({ side, stack: [...result], point: p, triple, turn, action: 'remove' });
      }
      result.push(p);
      trace?.({ side, stack: [...result], point: p, action: 'add' });
    }
    return result.slice(0, -1);
  };
  return [...half(sorted, 'Nửa dưới'), ...half(sorted.reverse(), 'Nửa trên')];
}

export function clipCell(polygon, site, neighbor) {
  const dx = neighbor[0] - site[0];
  const dy = neighbor[1] - site[1];
  const mx = (site[0] + neighbor[0]) / 2;
  const my = (site[1] + neighbor[1]) / 2;
  const side = p => (p[0] - mx) * dx + (p[1] - my) * dy;
  const result = [];
  let previous = polygon.at(-1);
  let before = side(previous);
  for (const next of polygon) {
    const after = side(next);
    if ((before <= 0) !== (after <= 0)) {
      const t = before / (before - after);
      result.push([previous[0] + t * (next[0] - previous[0]), previous[1] + t * (next[1] - previous[1])]);
    }
    if (after <= 0) result.push(next);
    previous = next;
    before = after;
  }
  return result;
}

export function solve(points) {
  const timings = [];
  const measure = (index, run, count) => {
    const start = performance.now();
    const result = run();
    timings.push({ algorithm: algorithms[index], ms: performance.now() - start, elements: count(result) });
    return result;
  };

  const hull = measure(0, () => hullOf(points), result => result.length);
  const mesh = measure(1, () => Delaunay.from(points), result => hull.length > 2 ? result.triangles.length / 3 : 0);
  const dual = measure(2, () => {
    const diagram = mesh.voronoi(plotBounds);
    return { diagram, count: [...diagram.cellPolygons()].length };
  }, result => result.count);
  const cells = measure(3, () => {
    const [left, bottom, right, top] = plotBounds;
    const boundary = [[left, bottom], [right, bottom], [right, top], [left, top]];
    return points.map((site, index) => {
      let polygon = boundary;
      for (let i = 0; i < points.length && polygon.length; i++) {
        if (i !== index) polygon = clipCell(polygon, site, points[i]);
      }
      return polygon;
    });
  }, result => result.filter(cell => cell.length > 2).length);

  return { hull, mesh, dual: dual.diagram, cells, timings };
}
