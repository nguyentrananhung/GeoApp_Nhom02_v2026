import { Delaunay } from 'd3-delaunay';

const gaussian = [1, 4, 6, 4, 1];
const framePoints = (width, height) => [[0, 0], [width, 0], [width, height], [0, height]];

function gradients({ width, height, data }) {
  const length = width * height;
  const gray = new Float32Array(length);
  const horizontal = new Float32Array(length);
  const smooth = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const pixel = i * 4;
    gray[i] = 0.2126 * data[pixel] + 0.7152 * data[pixel + 1] + 0.0722 * data[pixel + 2];
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const row = y * width;
      for (let k = -2; k <= 2; k++) {
        horizontal[row + x] += gaussian[k + 2] * gray[row + Math.max(0, Math.min(width - 1, x + k))] / 16;
      }
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let k = -2; k <= 2; k++) {
        const row = Math.max(0, Math.min(height - 1, y + k)) * width;
        smooth[y * width + x] += gaussian[k + 2] * horizontal[row + x] / 16;
      }
    }
  }

  const gx = new Float32Array(length);
  const gy = new Float32Array(length);
  const magnitude = new Float32Array(length);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const top = i - width;
      const bottom = i + width;
      gx[i] = smooth[top + 1] + 2 * smooth[i + 1] + smooth[bottom + 1]
        - smooth[top - 1] - 2 * smooth[i - 1] - smooth[bottom - 1];
      gy[i] = smooth[bottom - 1] + 2 * smooth[bottom] + smooth[bottom + 1]
        - smooth[top - 1] - 2 * smooth[top] - smooth[top + 1];
      magnitude[i] = Math.hypot(gx[i], gy[i]);
    }
  }
  return { gx, gy, magnitude };
}

function detectEdges(width, height, { gx, gy, magnitude }) {
  const edges = new Uint8Array(width * height);
  const strength = new Float32Array(edges.length);
  const peaks = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const value = magnitude[i];
      if (value < 1) continue;
      const ax = Math.abs(gx[i]);
      const ay = Math.abs(gy[i]);
      let step;
      if (ay <= ax * 0.4142) step = 1;
      else if (ay >= ax * 2.4142) step = width;
      else step = gx[i] * gy[i] >= 0 ? width + 1 : width - 1;
      if (value >= magnitude[i - step] && value > magnitude[i + step]) {
        strength[i] = value;
        peaks.push(value);
      }
    }
  }
  if (!peaks.length) return { edges, strength };

  // Adapt the high threshold to each image and follow connected weak pixels.
  peaks.sort((a, b) => a - b);
  const high = peaks[Math.floor(0.8 * (peaks.length - 1))];
  const low = 0.4 * high;
  const queue = new Uint32Array(edges.length);
  let end = 0;
  for (let i = 0; i < strength.length; i++) {
    if (strength[i] >= high) {
      edges[i] = 1;
      queue[end++] = i;
    }
  }
  for (let start = 0; start < end; start++) {
    const i = queue[start];
    // Candidate peaks are interior pixels, so their neighbors stay in bounds.
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const next = i + dy * width + dx;
        if (!edges[next] && strength[next] >= low) {
          edges[next] = 1;
          queue[end++] = next;
        }
      }
    }
  }
  return { edges, strength };
}

function detectCorners(width, height, { gx, gy }) {
  const scores = new Float32Array(width * height);
  let strongest = 0;
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      let xx = 0;
      let yy = 0;
      let xy = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const i = (y + dy) * width + x + dx;
          xx += gx[i] * gx[i];
          yy += gy[i] * gy[i];
          xy += gx[i] * gy[i];
        }
      }
      // Shi–Tomasi uses the smaller eigenvalue of the local gradient matrix.
      const score = (xx + yy - Math.hypot(xx - yy, 2 * xy)) / 2;
      scores[y * width + x] = score;
      strongest = Math.max(strongest, score);
    }
  }

  const corners = [];
  const threshold = Math.max(1, strongest * 0.01);
  for (let i = 0; i < scores.length; i++) {
    if (scores[i] < threshold) continue;
    let peak = true;
    for (let dy = -1; dy <= 1 && peak; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (scores[i + dy * width + dx] > scores[i]) {
          peak = false;
          break;
        }
      }
    }
    if (peak) corners.push(i);
  }
  return corners.sort((a, b) => scores[b] - scores[a]);
}

export function detectImageFeatures(image) {
  const derivatives = gradients(image);
  const { width, height } = image;
  const { edges, strength } = detectEdges(width, height, derivatives);
  return { edges, strength, corners: detectCorners(width, height, derivatives) };
}

function radicalInverse(index, base) {
  let place = 1 / base;
  let value = 0;
  while (index > 0) {
    value += (index % base) * place;
    index = Math.floor(index / base);
    place /= base;
  }
  return value;
}

function fillUniform(points, width, height, total) {
  const used = new Set(points.map(point => point.join(',')));
  for (let i = 1; points.length < total; i++) {
    const point = [width * radicalInverse(i, 2), height * radicalInverse(i, 3)];
    const key = point.join(',');
    if (used.has(key)) continue;
    used.add(key);
    points.push(point);
  }
}

function adaptivePoints(width, height, total, features) {
  const points = framePoints(width, height);
  const spacing = Math.max(2, Math.sqrt(width * height / total) * 0.38);
  const bins = new Map();
  const addPixel = index => {
    const x = index % width + 0.5;
    const y = Math.floor(index / width) + 0.5;
    const bx = Math.floor(x / spacing);
    const by = Math.floor(y / spacing);
    for (let row = by - 1; row <= by + 1; row++) {
      for (let column = bx - 1; column <= bx + 1; column++) {
        const nearby = bins.get(column + ',' + row);
        if (nearby?.some(([px, py]) => (x - px) ** 2 + (y - py) ** 2 < spacing ** 2)) return;
      }
    }
    const point = [x, y];
    const key = bx + ',' + by;
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(point);
    points.push(point);
  };

  const free = total - points.length;
  const cornerLimit = points.length + Math.round(free * 0.2);
  for (const index of features.corners) {
    if (points.length >= cornerLimit) break;
    addPixel(index);
  }
  const corners = points.slice(4);
  const edgeStart = points.length;
  const edgeLimit = edgeStart + Math.round(free * 0.5);
  for (const index of features.edgeCandidates) {
    if (points.length >= edgeLimit) break;
    addPixel(index);
  }
  const edgePointCount = points.length - edgeStart;

  fillUniform(points, width, height, total);
  return { points, corners, edgePointCount };
}

const cross = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);

function colorMosaicInJs(image, points, triangles) {
  const { width, height, data } = image;
  const colors = new Uint8ClampedArray(triangles.length);
  const covered = new Uint8Array(width * height);
  let coveredPixels = 0;
  let error = 0;

  for (let i = 0; i < triangles.length; i += 3) {
    const a = points[triangles[i]];
    const b = points[triangles[i + 1]];
    const c = points[triangles[i + 2]];
    const direction = Math.sign(cross(a, b, ...c));
    const left = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const right = Math.min(width - 1, Math.floor(Math.max(a[0], b[0], c[0])));
    const top = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const bottom = Math.min(height - 1, Math.floor(Math.max(a[1], b[1], c[1])));
    let count = 0;
    let red = 0;
    let green = 0;
    let blue = 0;
    let squared = 0;

    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const pixel = y * width + x;
        if (covered[pixel]) continue;
        const px = x + 0.5;
        const py = y + 0.5;
        if (direction * cross(a, b, px, py) < -1e-8 ||
            direction * cross(b, c, px, py) < -1e-8 ||
            direction * cross(c, a, px, py) < -1e-8) continue;
        covered[pixel] = 1;
        const r = data[4 * pixel];
        const g = data[4 * pixel + 1];
        const blueChannel = data[4 * pixel + 2];
        red += r;
        green += g;
        blue += blueChannel;
        squared += r * r + g * g + blueChannel * blueChannel;
        count++;
      }
    }

    if (count === 0) {
      const x = Math.min(width - 1, Math.floor((a[0] + b[0] + c[0]) / 3));
      const y = Math.min(height - 1, Math.floor((a[1] + b[1] + c[1]) / 3));
      const pixel = (y * width + x) * 4;
      colors.set(data.subarray(pixel, pixel + 3), i);
      continue;
    }
    const r = Math.round(red / count);
    const g = Math.round(green / count);
    const bColor = Math.round(blue / count);
    colors.set([r, g, bColor], i);
    coveredPixels += count;
    error += squared - 2 * (r * red + g * green + bColor * blue) + count * (r * r + g * g + bColor * bColor);
  }
  return { colors, coveredPixels, rmse: Math.sqrt(Math.max(0, error) / (3 * coveredPixels)) };
}

export function prepareMosaic(image, colorMosaic = colorMosaicInJs) {
  const { width, height, data } = image;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2 ||
      data?.length !== width * height * 4) {
    throw new Error('Ảnh hoặc số điểm không hợp lệ.');
  }

  const { edges, strength, corners } = detectImageFeatures(image);
  const edgeCandidates = [];
  for (let i = 0; i < edges.length; i++) {
    if (edges[i]) edgeCandidates.push(i);
  }
  edgeCandidates.sort((a, b) => strength[b] - strength[a]);

  function reconstruct(points) {
    const { triangles } = Delaunay.from(points);
    try {
      return { points, triangles, ...colorMosaic(image, points, triangles) };
    } catch (error) {
      if (colorMosaic === colorMosaicInJs) throw error;
      return { points, triangles, ...colorMosaicInJs(image, points, triangles) };
    }
  }

  return total => {
    if (!Number.isInteger(total) || total < 4) throw new Error('Ảnh hoặc số điểm không hợp lệ.');
    const adaptive = adaptivePoints(width, height, total, { corners, edgeCandidates });
    const uniform = framePoints(width, height);
    fillUniform(uniform, width, height, total);
    return {
      edges,
      corners: adaptive.corners,
      edgePointCount: adaptive.edgePointCount,
      adaptive: reconstruct(adaptive.points),
      uniform: reconstruct(uniform),
    };
  };
}

export function analyzeMosaic(image, total) {
  return prepareMosaic(image)(total);
}
