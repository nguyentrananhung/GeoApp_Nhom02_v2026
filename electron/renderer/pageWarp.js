import { pageMesh } from './pageFlatten.js';
import { createWasmWorkspace } from './wasmMemory.js';

export function createPageWarp(instance) {
  const { warp_page: warpPage } = instance.exports;
  const allocate = createWasmWorkspace(instance);

  return (image, model) => {
    const { width, height, data } = image;
    const { target, source, triangles } = pageMesh(width, height, model);
    const { buffer, offsets } = allocate(
      data.byteLength, data.byteLength, width * height, target.length * 16, source.length * 8, triangles.byteLength,
    );
    const [input, output, visited, targetAt, sourceYAt, trianglesAt] = offsets;
    new Uint8Array(buffer, input, data.length).set(data);
    new Uint8Array(buffer, visited, width * height).fill(0);
    const xy = new Float64Array(buffer, targetAt, target.length * 2);
    const sy = new Float64Array(buffer, sourceYAt, source.length);
    for (let i = 0; i < target.length; i++) {
      xy[2 * i] = target[i][0];
      xy[2 * i + 1] = target[i][1];
      sy[i] = source[i][1];
    }
    new Uint32Array(buffer, trianglesAt, triangles.length).set(triangles);
    const coveredPixels = warpPage(input, output, visited, width, height,
      targetAt, sourceYAt, trianglesAt, triangles.length);
    if (coveredPixels !== width * height) throw new Error('Lưới Wasm chưa phủ kín trang.');

    return {
      triangles, coveredPixels,
      image: { width, height, data: new Uint8ClampedArray(buffer, output, data.length).slice() },
    };
  };
}
