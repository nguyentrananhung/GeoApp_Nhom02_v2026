import { analyzeMosaic } from './mosaic.js';

self.onmessage = ({ data: { image, budget } }) => {
  try {
    const start = performance.now();
    const result = analyzeMosaic(image, budget);
    result.elapsedMs = performance.now() - start;
    self.postMessage({ result }, [
      result.edges.buffer,
      result.adaptive.triangles.buffer, result.adaptive.colors.buffer,
      result.uniform.triangles.buffer, result.uniform.colors.buffer,
    ]);
  } catch {
    self.postMessage({ message: 'Không dựng được tranh từ ảnh này. Thử giảm số điểm hoặc chọn ảnh khác.' });
  }
};
