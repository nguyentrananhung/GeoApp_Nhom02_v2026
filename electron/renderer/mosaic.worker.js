import { prepareMosaic } from './mosaic.js';

let render;

self.onmessage = ({ data: { image, budget } }) => {
  try {
    const start = performance.now();
    if (image) render = prepareMosaic(image);
    const result = render(budget);
    result.elapsedMs = performance.now() - start;
    // Copy the edge mask so the next budget can reuse the original in this worker.
    self.postMessage({ budget, result }, [
      result.adaptive.triangles.buffer, result.adaptive.colors.buffer,
      result.uniform.triangles.buffer, result.uniform.colors.buffer,
    ]);
  } catch {
    self.postMessage({ budget, message: 'Không dựng được tranh từ ảnh này. Thử giảm số điểm hoặc chọn ảnh khác.' });
  }
};
