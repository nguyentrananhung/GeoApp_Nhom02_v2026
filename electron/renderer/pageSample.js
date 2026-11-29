const text = [
  'Hình học tính toán quan tâm đến cách biểu diễn không gian',
  'bằng những cấu trúc có thể quan sát và đo được. Một tập',
  'điểm đơn giản có thể tạo nên đường bao, lưới tam giác',
  'hoặc những vùng chia theo khoảng cách tới từng điểm.',
  '',
  'Khi chụp một trang sách đang mở, phần giấy sát gáy',
  'thường uốn cong. Các dòng chữ trên ảnh cũng đi theo',
  'độ cong đó, dù trên trang phẳng chúng nằm ngang.',
  '',
  'Ta có thể tìm lại đường đi của các dòng chữ trên ảnh',
  'và dùng những điểm dò được làm các đỉnh tam giác.',
  'Mỗi tam giác biến dạng theo các đỉnh của nó, kéo vùng',
  'giấy nhỏ bên trong về lại vị trí tương ứng trên mặt phẳng.',
  '',
  'Hãy kéo vạch so sánh qua các dòng bên trái để quan sát',
  'mức thay đổi, rồi mở lớp Lưới để xem các mốc được dò.',
];

export function createPageSample() {
  const canvas = document.createElement('canvas');
  const width = canvas.width = 660;
  const height = canvas.height = 548;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f6f0df';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#312921';
  ctx.font = 'bold 36px Georgia, serif';
  ctx.fillText('Một trang hình học', 63, 67);
  ctx.font = '21px Georgia, serif';
  text.forEach((line, i) => ctx.fillText(line, 65, 116 + i * 24));

  const flatImage = ctx.getImageData(0, 0, width, height);
  const curved = ctx.createImageData(width, height);
  for (let x = 0; x < width; x++) {
    const fraction = x / width;
    const bend = 61 * (1 - fraction) ** 3 - 1 - 8 * fraction;
    const light = 1 - 0.14 * Math.exp(-fraction * 11);
    for (let y = 0; y < height; y++) {
      const sy = (y - bend * 1.13) / (1 - bend * 0.29 / height);
      const row = Math.max(0, Math.min(height - 1, Math.floor(sy)));
      const next = Math.min(row + 1, height - 1);
      const mix = sy < 0 || sy >= height - 1 ? 0 : sy - row;
      const offset = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        curved.data[offset + channel] = light * (flatImage.data[(row * width + x) * 4 + channel] * (1 - mix)
          + flatImage.data[(next * width + x) * 4 + channel] * mix);
      }
      curved.data[offset + 3] = 255;
    }
  }
  return { name: 'Trang sách mẫu', image: curved };
}
