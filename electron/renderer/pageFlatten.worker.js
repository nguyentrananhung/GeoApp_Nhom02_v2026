import { detectPageLines, flattenPage } from './pageFlatten.js';

self.onmessage = ({ data: { image, model: correction } }) => {
  try {
    const model = correction ?? detectPageLines(image);
    if (!model) {
      self.postMessage({ message: 'Chưa tìm đủ dòng chữ. Hãy thử ảnh rõ nét, chụp một trang và cắt sát mép.' });
      return;
    }
    const result = flattenPage(image, model);
    self.postMessage({ model, result }, [result.image.data.buffer, result.triangles.buffer]);
  } catch {
    self.postMessage({ message: 'Không làm phẳng được ảnh này. Hãy thử ảnh khác.' });
  }
};
