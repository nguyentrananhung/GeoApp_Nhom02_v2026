export function createMosaicSample() {
  const width = 720;
  const height = 480;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  function shape(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fill();
  }

  const sky = ctx.createLinearGradient(0, 0, 0, 310);
  sky.addColorStop(0, '#343857');
  sky.addColorStop(0.56, '#826289');
  sky.addColorStop(1, '#f1a477');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#ffdda0';
  ctx.beginPath();
  ctx.arc(515, 136, 62, 0, 2 * Math.PI);
  ctx.fill();

  shape('#74577c', [[0, 225], [110, 120], [175, 181], [250, 110], [316, 178], [371, 151], [495, 231], [576, 205], [632, 145], [720, 221], [720, 285], [0, 285]]);
  shape('#454665', [[0, 260], [85, 181], [130, 217], [211, 160], [299, 237], [394, 199], [514, 261], [617, 196], [720, 254], [720, 305], [0, 305]]);
  shape('#222d42', [[0, 272], [98, 233], [233, 271], [332, 237], [473, 285], [592, 239], [720, 269], [720, 313], [0, 313]]);

  const water = ctx.createLinearGradient(0, 299, 0, height);
  water.addColorStop(0, '#79617e');
  water.addColorStop(1, '#1b384e');
  ctx.fillStyle = water;
  ctx.fillRect(0, 300, width, height - 300);
  ctx.fillStyle = '#1a2535';
  ctx.fillRect(0, 287, width, 19);

  const houses = [
    [44, 63, 33, '#563b56'], [100, 52, 53, '#a15f62'], [145, 72, 35, '#c4816c'],
    [209, 50, 72, '#6e465b'], [252, 65, 47, '#b67263'], [311, 41, 59, '#76506c'],
    [351, 75, 39, '#d4946e'], [415, 57, 66, '#a16066'], [468, 61, 42, '#643e56'],
    [523, 51, 60, '#bd7a66'], [571, 66, 45, '#9a5963'], [629, 55, 31, '#69495c'],
  ];

  for (const [x, w, h, color] of houses) {
    const y = 291 - h;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    shape('#2b263b', [[x - 4, y + 2], [x + w / 2, y - 23], [x + w + 4, y + 2]]);
    ctx.fillStyle = '#ffcc88';
    for (let windowX = x + 9; windowX < x + w - 9; windowX += 15) {
      for (let windowY = y + 11; windowY + 8 < 287; windowY += 15) ctx.fillRect(windowX, windowY, 6, 8);
    }
    ctx.globalAlpha = 0.23;
    ctx.fillStyle = color;
    ctx.fillRect(x + 4, 309, w - 8, h * 0.55);
    ctx.globalAlpha = 1;
  }

  for (let i = 0; i < 38; i++) {
    const y = 319 + (i * 23) % 146;
    const x = 13 + (i * 137) % 655;
    ctx.fillStyle = i % 4 === 0 ? '#c28691' : '#7986a0';
    ctx.globalAlpha = 0.26 + (i % 3) * 0.08;
    ctx.fillRect(x, y, 15 + (i * 19) % 85, 1 + i % 2);
  }
  ctx.globalAlpha = 1;
  shape('#17263b', [[0, 417], [89, 434], [152, 465], [238, 480], [0, 480]]);
  shape('#17263b', [[720, 405], [670, 425], [656, 446], [567, 480], [720, 480]]);

  return { name: 'Phố ven hồ', image: ctx.getImageData(0, 0, width, height) };
}
