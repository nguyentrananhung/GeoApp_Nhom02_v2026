import assert from 'node:assert/strict';
import test from 'node:test';
import { incircle, orient2d } from 'robust-predicates';
import { generatePoints, hullOf, presets, solve } from '../geometry.js';
import { buildTrace } from '../trace.js';

const seed = 20260409;
const demo = generatePoints({ id: 'demo', count: 12 }, seed);
const options = { detailed: false, siteIndex: 0 };

test('Hull trace records removals and produces the same final hull as the solver', () => {
  const frames = buildTrace(demo, '0', { ...options, detailed: true });
  const removal = frames.find(frame => frame.title.includes('Loại điểm'));
  assert.ok(removal);
  const removed = removal.markers.find(marker => marker.kind === 'removed').point;
  assert.ok(!removal.paths[0].points.includes(removed));
  assert.ok(removal.paths[1].points.includes(removed));
  assert.deepEqual(frames.at(-1).paths[0].points, hullOf(demo));
});

test('Bowyer–Watson ends with a valid triangulation in every preset', () => {
  const detail = buildTrace(demo, '1', { ...options, detailed: true });
  assert.ok(detail.some(frame => frame.circles?.length));
  assert.ok(detail.some(frame => frame.title.includes('Mở vùng trống')));

  for (const preset of presets) {
    const points = generatePoints(preset, seed);
    const frames = buildTrace(points, '1', options);
    const paths = frames.at(-1).paths ?? [];
    assert.equal(paths.length, solve(points).timings[1].elements, preset.id);
    for (const triangle of paths) {
      const coordinates = triangle.points.flat();
      const orientation = orient2d(...coordinates);
      assert.notEqual(orientation, 0, preset.id);
      for (const point of points) {
        assert.ok(incircle(...coordinates, ...point) * orientation >= 0, preset.id);
      }
    }
  }
});

test('Collinear sites have a dual diagram with one boundary between each pair of neighbors', () => {
  const points = generatePoints(presets.find(preset => preset.id === 'line'), seed);
  const frames = buildTrace(points, '2', options);
  assert.equal(frames.at(-1).paths.length, points.length - 1);
  assert.ok(frames.every(frame => !frame.circles));
});

test('Clipping steps are nested and converge to the selected dual Voronoi cell', () => {
  function area(polygon) {
    return Math.abs(polygon.reduce((sum, [x, y], index) => {
      const [nextX, nextY] = polygon[(index + 1) % polygon.length];
      return sum + x * nextY - y * nextX;
    }, 0)) / 2;
  }

  for (const points of [demo, generatePoints(presets.find(preset => preset.id === 'line'), seed)]) {
    const siteIndex = 4;
    const frames = buildTrace(points, '3', { ...options, siteIndex });
    const areas = frames.map(frame => area(frame.paths.find(path => path.fill).points));
    assert.ok(areas.every((value, index) => index === 0 || value <= areas[index - 1] + 1e-8));
    assert.ok(Math.abs(areas.at(-1) - area(solve(points).dual.cellPolygon(siteIndex))) < 1e-3);
  }
});
