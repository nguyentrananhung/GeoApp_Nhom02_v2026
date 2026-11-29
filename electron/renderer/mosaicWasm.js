import { createWasmWorkspace } from './wasmMemory.js';

export function createMosaicColors(instance) {
  const { color_mosaic: colorMosaic } = instance.exports;
  const allocate = createWasmWorkspace(instance);
  let cachedData;

  return ({ width, height, data }, points, triangles) => {
    const { buffer, offsets } = allocate(
      data.byteLength, width * height, points.length * 16, triangles.byteLength, triangles.length, 8,
    );
    const [input, visited, coordinates, indices, colorsAt, errorAt] = offsets;
    // The first region keeps its offset when WebAssembly grows its memory.
    if (cachedData !== data) {
      new Uint8Array(buffer, input, data.length).set(data);
      cachedData = data;
    }
    new Uint8Array(buffer, visited, width * height).fill(0);
    const positions = new Float64Array(buffer, coordinates, points.length * 2);
    for (let i = 0; i < points.length; i++) {
      positions[2 * i] = points[i][0];
      positions[2 * i + 1] = points[i][1];
    }
    new Uint32Array(buffer, indices, triangles.length).set(triangles);
    const coveredPixels = colorMosaic(input, visited, width, height, coordinates, indices, triangles.length, colorsAt, errorAt);
    if (coveredPixels !== width * height) throw new Error('Lưới Wasm chưa phủ kín ảnh.');
    const error = new Float64Array(buffer, errorAt, 1)[0];
    return {
      colors: new Uint8ClampedArray(buffer, colorsAt, triangles.length).slice(),
      coveredPixels, rmse: Math.sqrt(Math.max(0, error) / (3 * coveredPixels)),
    };
  };
}
