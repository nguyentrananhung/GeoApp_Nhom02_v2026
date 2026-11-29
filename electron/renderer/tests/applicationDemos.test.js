import test from 'node:test';
import assert from 'node:assert/strict';
import { findCoverageGap, importCoverage } from '../stationCoverage.js';
import { fitPackingBox, segmentObject } from '../packing.js';

test('Voronoi finds the interior of a four-station layout and recalculates after adding a station', () => {
  const boundary = [[[0, 0], [10, 0], [10, 10], [0, 10]]];
  const sites = boundary[0];
  const before = findCoverageGap(sites, boundary);
  assert.deepEqual(before.point, [5, 5]);
  assert.ok(Math.abs(before.radius - Math.sqrt(50)) < 1e-8);
  assert.equal(findCoverageGap([...sites, before.point], boundary).radius, 5);
});

test('when the Voronoi vertex is in a hole, the maximum can occur where a cell edge meets the hole', () => {
  const boundary = [[[0, 0], [10, 0], [10, 10], [0, 10]], [[4, 3], [6, 3], [6, 7], [4, 7]]];
  const gap = findCoverageGap(boundary[0], boundary);
  assert.ok(gap.point[0] === 4 || gap.point[0] === 6);
  assert.equal(gap.point[1], 5);
  assert.ok(Math.abs(gap.radius - Math.sqrt(41)) < 1e-8);
});

test('a concave boundary and duplicate stations are handled without candidate points outside the area', () => {
  const boundary = [[[0, 0], [10, 0], [10, 2], [2, 2], [2, 10], [0, 10]]];
  const gap = findCoverageGap([[0, 0], [0, 0]], boundary);
  assert.ok(gap.point[0] <= 2 || gap.point[1] <= 2);
  assert.ok(Math.abs(gap.radius - Math.hypot(10, 2)) < 1e-8);
});

test('station input accepts GeoJSON boundary and points together and CSV points separately', () => {
  const ring = [[105, 21], [105.01, 21], [105.01, 21.01], [105, 21]];
  const point = [105.005, 21.002];
  const parsed = importCoverage(JSON.stringify({ type: 'FeatureCollection', features: [
    { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] } },
    { type: 'Feature', geometry: { type: 'Point', coordinates: [...point, 20] } },
  ] }), 'campus.geojson');
  assert.deepEqual(parsed, { boundary: [ring.slice(0, -1)], stations: [point] });
  assert.deepEqual(importCoverage('longitude,latitude\n105.005,21.002', 'sites.csv'), { boundary: null, stations: [point] });
  assert.throws(() => importCoverage(JSON.stringify({ type: 'Polygon', coordinates: [ring.slice(0, -1)] }), 'open.geojson'));
});

test('rotating calipers recover a rotated 8 by 3 rectangle with internal and duplicate points', () => {
  const angle = 0.35;
  const points = [[0, 0], [8, 0], [8, 3], [0, 3], [2, 1], [0, 0]]
    .map(([x, y]) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)]);
  const result = fitPackingBox(points);
  assert.equal(result.hull.length, 4);
  assert.ok(Math.abs(result.best.area - 24) < 1e-8);
  assert.ok(result.aligned.area > 24);
  for (const frame of result.frames) assert.ok(frame.area >= 24 - 1e-8);
});

test('image segmentation keeps the largest component and fits the full pixel extents', () => {
  const width = 20;
  const height = 18;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  function shade(x, y) {
    data.fill(20, (y * width + x) * 4, (y * width + x) * 4 + 3);
  }
  for (let y = 5; y < 13; y++) for (let x = 4; x < 16; x++) shade(x, y);
  shade(2, 2);
  const result = segmentObject({width, height, data}, 35);
  assert.equal(result.mask[2 * width + 2], 0);
  assert.equal(result.count, 96);
  assert.equal(fitPackingBox(result.points).best.area, 96);
  assert.equal(segmentObject({width, height, data: new Uint8ClampedArray(data.length).fill(255)}, 35), null);
});
