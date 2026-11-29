const maxSide = 768;

export async function readLocalImage(file, background) {
  if (file.size > 25_000_000) throw new Error('Chọn tệp ảnh không quá 25 MB.');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Không đọc được ảnh. Hãy chọn tệp PNG, JPEG hoặc WebP.');
  }
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, Math.round(bitmap.width * scale));
    canvas.height = Math.max(2, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { name: file.name, image: ctx.getImageData(0, 0, canvas.width, canvas.height) };
  } finally {
    bitmap.close();
  }
}
