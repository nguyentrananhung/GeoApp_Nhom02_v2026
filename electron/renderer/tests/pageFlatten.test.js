import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { detectPageLines, flattenPage } from '../pageFlatten.js';
import { createPageWarp } from '../pageWarp.js';

const width = 360;
const height = 280;
const rows = [60, 94, 128, 162, 196, 230];
const bend = x => Math.round(28 * (1 - x / width) ** 2 - 8);

function page(curved) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let x = 12; x < width - 12; x++) {
    if (x % 17 < 4) continue;
    for (const row of rows) {
      for (let dy = -2; dy <= 2; dy++) {
        const i = ((row + dy + (curved ? bend(x) : 0)) * width + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 28;
      }
    }
  }
  return { width, height, data };
}

function deviation(image) {
  let total = 0;
  let samples = 0;
  for (let x = 26; x < width - 26; x++) {
    for (let y = 39; y < height - 35; y++) {
      if (image.data[(y * width + x) * 4] > 100) continue;
      total += Math.min(...rows.map(row => (y - row) ** 2));
      samples++;
    }
  }
  return Math.sqrt(total / samples);
}

test('traces curved print lines and straightens them through a full Delaunay mesh', () => {
  const original = page(true);
  const model = detectPageLines(original);
  assert.equal(model.lines.length, rows.length);
  const result = flattenPage(original, model);
  assert.ok(result.triangles.length > 60);
  assert.equal(result.coveredPixels, width * height);
  assert.ok(deviation(result.image) < deviation(original) * 0.52,
    `${deviation(original)} before versus ${deviation(result.image)} after`);
});

test('keeps flat lines nearly unchanged and rejects a blank page', () => {
  const original = page(false);
  const result = flattenPage(original, detectPageLines(original));
  assert.ok(deviation(result.image) <= deviation(original) + 0.5);
  assert.equal(detectPageLines({ width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) }), null);
});

test('prebuilt C++ Wasm matches the JavaScript warp and reuses its memory across pages', async () => {
  const bytes = await readFile(new URL('../geometry_kernels.wasm', import.meta.url));
  const { instance } = await WebAssembly.instantiate(bytes);
  const warp = createPageWarp(instance);
  for (const curved of [true, false, true]) {
    const original = page(curved);
    const model = detectPageLines(original);
    assert.deepEqual(warp(original, model), flattenPage(original, model));
  }
});
