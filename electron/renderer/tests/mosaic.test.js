import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { analyzeMosaic, detectImageFeatures, prepareMosaic } from '../mosaic.js';
import { createMosaicColors } from '../mosaicWasm.js';

function image(width, height, pixel) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set([...pixel(x, y), 255], (y * width + x) * 4);
  }
  return { width, height, data };
}

test('Canny nhận diện biên thẳng và giữ vùng đồng màu sạch', () => {
  const source = image(64, 48, x => x >= 32 ? [240, 240, 240] : [25, 25, 25]);
  const { edges } = detectImageFeatures(source);
  const border = [];
  for (let index = 0; index < edges.length; index++) {
    if (edges[index]) border.push(index % source.width);
  }
  assert.ok(border.length >= 40);
  assert.ok(border.every(x => Math.abs(x - 32) <= 1));
});

test('Shi–Tomasi tìm được bốn góc của hình chữ nhật', () => {
  const source = image(64, 64, (x, y) =>
    x >= 16 && x < 48 && y >= 16 && y < 48 ? [255, 240, 190] : [10, 20, 40]);
  const result = analyzeMosaic(source, 80);
  for (const [x, y] of [[16, 16], [48, 16], [48, 48], [16, 48]]) {
    assert.ok(result.corners.some(([px, py]) => Math.hypot(px - x, py - y) < 3.5),
      `Missing detected corner near ${x},${y}`);
  }
  assert.equal(result.adaptive.points.length, 80);
  assert.equal(result.uniform.points.length, 80);
  assert.equal(new Set(result.adaptive.points.map(String)).size, 80);
  assert.ok(result.edgePointCount > 0);
  assert.ok(result.adaptive.rmse < result.uniform.rmse);
});

test('Ảnh đồng màu dùng điểm dự phòng và tái tạo màu chính xác ở cả hai cách lấy mẫu', () => {
  const source = image(12, 8, () => [37, 92, 144]);
  const result = analyzeMosaic(source, 100);
  assert.equal(result.corners.length, 0);
  assert.equal(result.edgePointCount, 0);
  assert.equal(result.edges.some(Boolean), false);
  for (const variant of [result.adaptive, result.uniform]) {
    assert.equal(variant.points.length, 100);
    assert.equal(variant.coveredPixels, 96);
    assert.equal(variant.rmse, 0);
    assert.deepEqual(Array.from(variant.colors.slice(0, 3)), [37, 92, 144]);
  }
});

test('Lưới 5.000 điểm phủ kín ảnh ở cả hai cách lấy mẫu', () => {
  const source = image(384, 256, (x, y) =>
    (Math.floor(x / 24) + Math.floor(y / 16)) % 2 ? [240, 220, 90] : [20, 30, 55]);
  const result = analyzeMosaic(source, 5000);
  for (const variant of [result.adaptive, result.uniform]) {
    assert.equal(variant.points.length, 5000);
    assert.equal(new Set(variant.triangles).size, 5000);
    assert.equal(variant.coveredPixels, source.width * source.height);
    assert.ok(Number.isFinite(variant.rmse));
  }
});

test('Phân tích lại cùng ảnh với số điểm khác cho kết quả giống dựng mới', () => {
  const source = image(48, 36, (x, y) => x > 11 && y > 9 ? [40, 100, 180] : [235, 215, 195]);
  const render = prepareMosaic(source);
  const first = render(107);
  const second = render(253);
  assert.deepEqual(first, analyzeMosaic(source, 107));
  assert.deepEqual(second, analyzeMosaic(source, 253));
  assert.strictEqual(first.edges, second.edges);
});

test('C++ Wasm và JavaScript tô khớp hai lưới 10.000 điểm và phủ kín ảnh', async () => {
  const bytes = await readFile(new URL('../geometry_kernels.wasm', import.meta.url));
  const { instance } = await WebAssembly.instantiate(bytes);
  const source = image(384, 256, (x, y) =>
    (Math.floor(x / 24) + Math.floor(y / 16)) % 2 ? [240, 220, 90] : [20, 30, 55]);
  const result = prepareMosaic(source, createMosaicColors(instance))(10_000);
  assert.deepEqual(result, analyzeMosaic(source, 10_000));
  for (const variant of [result.adaptive, result.uniform]) {
    assert.equal(new Set(variant.triangles).size, 10_000);
    assert.equal(variant.coveredPixels, source.width * source.height);
  }
});
