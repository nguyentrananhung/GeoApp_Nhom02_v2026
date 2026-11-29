import { prepareMosaic } from './mosaic.js';
import { loadGeometryWasm } from './geometryWasm.js';
import { createMosaicColors } from './mosaicWasm.js';
import { closeMosaicBitmaps, drawMosaicTriangles } from './mosaicPaint.js';

let render;
let source;
let canvas;

function clearBitmaps(result) {
  closeMosaicBitmaps(result);
  delete result.uniform.bitmap;
  delete result.adaptive.bitmap;
}

function prepareBitmaps(result) {
  if (typeof OffscreenCanvas !== 'function') return [];
  try {
    canvas ??= new OffscreenCanvas(source.width, source.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];
    for (const variant of [result.uniform, result.adaptive]) {
      ctx.putImageData(source, 0, 0);
      drawMosaicTriangles(ctx, variant);
      variant.bitmap = canvas.transferToImageBitmap();
    }
    return [result.uniform.bitmap, result.adaptive.bitmap];
  } catch {
    clearBitmaps(result);
    canvas = null;
    return [];
  }
}

self.onmessage = async ({ data: { image, budget } }) => {
  let result;
  try {
    const start = performance.now();
    if (image) {
      source = image;
      render = loadGeometryWasm()
        .then(instance => prepareMosaic(image, createMosaicColors(instance)))
        .catch(() => prepareMosaic(image));
      canvas = null;
    }
    result = (await render)(budget);
    const bitmaps = prepareBitmaps(result);
    result.elapsedMs = performance.now() - start;
    // Keep the original edge mask in the worker for the next budget.
    const geometry = [
      result.adaptive.triangles.buffer, result.adaptive.colors.buffer,
      result.uniform.triangles.buffer, result.uniform.colors.buffer,
    ];
    if (bitmaps.length) {
      try {
        self.postMessage({ budget, result }, [...bitmaps, ...geometry]);
        return;
      } catch {
        clearBitmaps(result);
      }
    }
    self.postMessage({ budget, result }, geometry);
  } catch {
    closeMosaicBitmaps(result);
    self.postMessage({ budget, message: 'Không dựng được tranh từ ảnh này. Thử giảm số điểm hoặc chọn ảnh khác.' });
  }
};
