import { generatePoints, presets, solve } from './geometry.js';

self.onmessage = ({ data: seed }) => {
  const results = presets.map(preset => {
    const points = generatePoints(preset, seed);
    return { ...preset, records: solve(points).timings };
  });
  self.postMessage(results);
};
