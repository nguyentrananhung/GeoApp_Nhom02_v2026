import { hullOf } from './geometry.js';

export function segmentObject({ width, height, data }, threshold) {
  const channels = [[], [], []];
  let transparent = 0;
  let samples = 0;
  function sample(x, y) {
    const offset = (y * width + x) * 4;
    samples++;
    if (data[offset + 3] < 24) {
      transparent++;
      return;
    }
    channels.forEach((values, channel) => values.push(data[offset + channel]));
  }
  for (let x = 0; x < width; x++) {
    sample(x, 0);
    sample(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    sample(0, y);
    sample(width - 1, y);
  }
  const alphaMask = transparent >= samples / 2;
  const [r, g, b] = channels.map(values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]);
  const candidate = new Uint8Array(width * height);
  const thresholdSquared = 3 * threshold ** 2;
  for (let i = 0; i < candidate.length; i++) {
    const offset = i * 4;
    candidate[i] = data[offset + 3] >= 24 && (alphaMask ||
      (data[offset] - r) ** 2 + (data[offset + 1] - g) ** 2 + (data[offset + 2] - b) ** 2 > thresholdSquared);
  }

  // Four-connected components keep isolated pixels from inflating the hull.
  const queue = new Int32Array(candidate.length);
  let largest = new Int32Array(0);
  function add(index, end) {
    if (!candidate[index]) return end;
    candidate[index] = 0;
    queue[end] = index;
    return end + 1;
  }
  for (let i = 0; i < candidate.length; i++) {
    if (!candidate[i]) continue;
    let end = add(i, 0);
    for (let head = 0; head < end; head++) {
      const point = queue[head];
      const x = point % width;
      if (x > 0) end = add(point - 1, end);
      if (x < width - 1) end = add(point + 1, end);
      if (point >= width) end = add(point - width, end);
      if (point + width < candidate.length) end = add(point + width, end);
    }
    if (end > largest.length) largest = queue.slice(0, end);
  }
  if (!largest.length) return null;

  const mask = candidate.fill(0);
  const left = new Int32Array(height).fill(width);
  const right = new Int32Array(height).fill(-1);
  for (const point of largest) {
    mask[point] = 1;
    const x = point % width;
    const y = Math.floor(point / width);
    left[y] = Math.min(left[y], x);
    right[y] = Math.max(right[y], x);
  }
  // Only the ends of each row can contribute to the hull. Include the full pixel area.
  const points = [];
  for (let y = 0; y < height; y++) {
    if (right[y] < 0) continue;
    points.push([left[y], y], [right[y] + 1, y], [right[y] + 1, y + 1], [left[y], y + 1]);
  }
  return { mask, points, count: largest.length, alphaMask };
}

export function fitPackingBox(points) {
  const hull = hullOf(points);
  if (hull.length < 3) return null;
  const dot = ([x, y], ux, uy) => x * ux + y * uy;

  function box(ux, uy, [maxU, maxV, minusMinU, minusMinV]) {
    const minU = -minusMinU;
    const minV = -minusMinV;
    const width = maxU - minU;
    const height = maxV - minV;
    return {
      angle: Math.atan2(uy, ux), width, height, area: width * height,
      corners: [[minU, minV], [maxU, minV], [maxU, maxV], [minU, maxV]]
        .map(([u, v]) => [u * ux - v * uy, u * uy + v * ux]),
    };
  }
  const aligned = box(1, 0, [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) =>
    Math.max(...hull.map(point => dot(point, x, y)))));
  const supports = [0, 0, 0, 0];
  let best = aligned;
  const frames = hull.map(([x, y], edge) => {
    const [nx, ny] = hull[(edge + 1) % hull.length];
    const length = Math.hypot(nx - x, ny - y);
    const ux = (nx - x) / length;
    const uy = (ny - y) / length;
    const directions = [[ux, uy], [-uy, ux], [-ux, -uy], [uy, -ux]];
    const extents = directions.map(([dx, dy], side) => {
      let current = supports[side];
      if (edge === 0) {
        for (let i = 1; i < hull.length; i++) {
          if (dot(hull[i], dx, dy) > dot(hull[current], dx, dy)) current = i;
        }
      } else {
        // The supporting vertex moves forward as the hull edge rotates CCW.
        let next = (current + 1) % hull.length;
        while (dot(hull[next], dx, dy) > dot(hull[current], dx, dy)) {
          current = next;
          next = (current + 1) % hull.length;
        }
      }
      supports[side] = current;
      return dot(hull[current], dx, dy);
    });
    const frame = box(ux, uy, extents);
    if (frame.area < best.area - 1e-8) best = frame;
    return frame;
  });
  return { hull, frames, aligned, best };
}
