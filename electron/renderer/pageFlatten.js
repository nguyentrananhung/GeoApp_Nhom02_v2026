import { Delaunay } from 'd3-delaunay';

const limit = (value, min, max) => Math.max(min, Math.min(max, value));

function stripInk(gray, width, height, x, radius) {
  const profile = new Float32Array(height);
  const left = Math.max(0, Math.round(x - radius));
  const right = Math.min(width - 1, Math.round(x + radius));
  const span = Math.max(5, Math.round(height * 0.023));
  for (let y = span; y < height - span; y++) {
    for (let col = left; col <= right; col++) {
      const above = gray[(y - span) * width + col];
      const below = gray[(y + span) * width + col];
      profile[y] += Math.max(0, Math.max(above, below) - gray[y * width + col] - 24);
    }
  }
  return profile.map((value, y) => (2 * value + (profile[y - 1] ?? 0) + (profile[y + 1] ?? 0)) / 4);
}

function correlation(reference, profile, offset, start, end) {
  let products = 0;
  let referenceNorm = 0;
  let stripNorm = 0;
  for (let y = start; y < end; y++) {
    const a = reference[y];
    const b = profile[y + offset] ?? 0;
    products += a * b;
    referenceNorm += a * a;
    stripNorm += b * b;
  }
  return stripNorm > 0 ? products / Math.sqrt(referenceNorm * stripNorm) : 0;
}

export function detectPageLines({ width, height, data }) {
  if (width < 70 || height < 70) return null;
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const offset = 4 * i;
    gray[i] = data[offset] * 0.2126 + data[offset + 1] * 0.7152 + data[offset + 2] * 0.0722;
  }
  const strips = limit(Math.round(width / 27), 9, 27);
  const xs = Array.from({ length: strips }, (_, i) => Math.round(0.04 * width + i * 0.92 * width / (strips - 1)));
  const step = xs[1] - xs[0];
  const profiles = xs.map(x => stripInk(gray, width, height, x, step * 0.57));
  const anchor = Math.floor((xs.length - 1) / 2);
  const reference = profiles[anchor];
  const top = Math.round(height * 0.09);
  const bottom = height - top;
  const threshold = Math.max(180, Math.max(...reference.slice(top, bottom)) * 0.18);
  const minGap = Math.max(9, Math.round(height * 0.022));
  const candidates = [];
  for (let y = top; y < bottom; y++) {
    if (reference[y] >= threshold && reference[y] >= reference[y - 1] && reference[y] > reference[y + 1]) candidates.push(y);
  }
  const peaks = [];
  candidates.sort((a, b) => reference[b] - reference[a]).forEach(y => {
    if (peaks.every(peak => Math.abs(y - peak) >= minGap)) peaks.push(y);
  });
  peaks.sort((a, b) => a - b);
  if (peaks.length < 3) return null;

  const shifts = Array(xs.length).fill(0);
  const supported = Array(xs.length).fill(false);
  supported[anchor] = true;
  const travel = Math.max(4, Math.round(step * 0.55));
  const maxOffset = Math.round(height * 0.15);
  for (const direction of [-1, 1]) {
    let previousShift = 0;
    let misses = 0;
    for (let k = anchor + direction; k >= 0 && k < xs.length; k += direction) {
      const profile = profiles[k];
      let bestShift = previousShift;
      let bestScore = -Infinity;
      for (let shift = Math.max(-maxOffset, previousShift - travel);
        shift <= Math.min(maxOffset, previousShift + travel); shift++) {
        const score = correlation(reference, profile, shift, top, bottom) - Math.abs(shift - previousShift) * 0.004;
        if (score > bestScore) {
          bestScore = score;
          bestShift = shift;
        }
      }
      if (bestScore >= 0.32) {
        previousShift = bestShift;
        supported[k] = true;
        misses = 0;
      } else misses++;
      shifts[k] = previousShift;
      if (misses === 2) {
        for (let i = k + direction; i >= 0 && i < xs.length; i += direction) shifts[i] = previousShift;
        break;
      }
    }
  }
  if (supported.filter(Boolean).length < Math.ceil(xs.length / 2)) return null;

  const lines = peaks.map((y, row) => {
    const offsets = xs.map((_, k) => {
      const expected = y + shifts[k];
      const profile = profiles[k];
      let best = expected;
      if (!supported[k] || k === anchor) return best;
      const adjust = Math.min(4, Math.floor(minGap / 3));
      const lower = (peaks[row - 1] ?? 0) + shifts[k] + adjust + 1;
      const upper = (peaks[row + 1] ?? height) + shifts[k] - adjust - 1;
      for (let v = Math.max(1, expected - adjust, lower); v <= Math.min(height - 2, expected + adjust, upper); v++) {
        if (profile[v] > (profile[best] ?? 0) * 1.06) best = v;
      }
      return best;
    });
    return {
      target: y + 0.5,
      ys: offsets.map((value, i) => limit((value * 2 + (offsets[i - 1] ?? value) + (offsets[i + 1] ?? value)) / 4 + 0.5, 1, height - 1)),
    };
  });
  return { xs, lines };
}

export function movePageLandmark(model, row, column, y, height) {
  const min = (model.lines[row - 1]?.ys[column] ?? 0) + 1;
  const max = (model.lines[row + 1]?.ys[column] ?? height) - 1;
  return {
    ...model,
    lines: model.lines.map((line, i) => i === row ? {
      ...line, ys: line.ys.map((value, j) => j === column ? limit(y, min, max) : value),
    } : line),
  };
}

export function pageMesh(width, height, { xs, lines }) {
  const columns = [0, ...xs, width];
  const source = [];
  const target = [];
  const rows = [{ target: 0, ys: xs.map(() => 0) }, ...lines, { target: height, ys: xs.map(() => height) }];
  for (const row of rows) {
    for (let col = 0; col < columns.length; col++) {
      const x = columns[col];
      source.push([x, row.ys[limit(col - 1, 0, xs.length - 1)]]);
      target.push([x, row.target]);
    }
  }
  return { source, target, triangles: Delaunay.from(target).triangles };
}

export function flattenPage(image, model) {
  const { width, height, data } = image;
  const mesh = pageMesh(width, height, model);
  const { source, target, triangles } = mesh;
  const output = new Uint8ClampedArray(data.length);
  const covered = new Uint8Array(width * height);
  let coveredPixels = 0;

  for (let i = 0; i < triangles.length; i += 3) {
    const ai = triangles[i];
    const bi = triangles[i + 1];
    const ci = triangles[i + 2];
    const [ax, ay] = target[ai];
    const [bx, by] = target[bi];
    const [cx, cy] = target[ci];
    const denominator = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(denominator) < 1e-9) continue;
    const [sa, sb, sc] = [source[ai][1], source[bi][1], source[ci][1]];
    const left = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const right = Math.min(width, Math.ceil(Math.max(ax, bx, cx)));
    const top = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const bottom = Math.min(height, Math.ceil(Math.max(ay, by, cy)));

    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const index = y * width + x;
        if (covered[index]) continue;
        const px = x + 0.5 - cx;
        const py = y + 0.5 - cy;
        const a = ((by - cy) * px + (cx - bx) * py) / denominator;
        const b = ((cy - ay) * px + (ax - cx) * py) / denominator;
        const c = 1 - a - b;
        if (a < -1e-8 || b < -1e-8 || c < -1e-8) continue;
        // The prototype keeps each landmark's x. Only the vertical sample needs interpolation.
        const sy = limit(a * sa + b * sb + c * sc - 0.5, 0, height - 1);
        const upper = Math.floor(sy);
        const fraction = sy - upper;
        const from = (upper * width + x) * 4;
        const to = (Math.min(height - 1, upper + 1) * width + x) * 4;
        for (let channel = 0; channel < 4; channel++) {
          output[index * 4 + channel] = data[from + channel] * (1 - fraction) + data[to + channel] * fraction;
        }
        covered[index] = 1;
        coveredPixels++;
      }
    }
  }
  return { triangles, image: { width, height, data: output }, coveredPixels };
}
