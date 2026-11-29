import { detectPageLines, flattenPage } from './pageFlatten.js';
import { createPageWarp } from './pageWarp.js';
import { loadGeometryWasm } from './geometryWasm.js';

let warp;
self.onmessage = async ({ data: { image, model: correction } }) => {
  try {
    const model = correction ?? detectPageLines(image);
    if (!model) {
      self.postMessage({ message: 'Chưa tìm đủ dòng chữ. Hãy thử ảnh rõ nét, chụp một trang và cắt sát mép.' });
      return;
    }
    warp ??= loadGeometryWasm().then(createPageWarp).catch(() => flattenPage);
    const render = await warp;
    let result;
    try {
      result = render(image, model);
    } catch (error) {
      if (render === flattenPage) throw error;
      result = flattenPage(image, model);
    }
    self.postMessage({ model, result }, [result.image.data.buffer, result.triangles.buffer]);
  } catch {
    self.postMessage({ message: 'Không làm phẳng được ảnh này. Hãy thử ảnh khác.' });
  }
};
