export function drawMosaicTriangles(ctx, { points, triangles, colors }, meshColor) {
  ctx.lineWidth = meshColor ? 1 : 0.75;
  if (meshColor) {
    ctx.strokeStyle = meshColor;
    ctx.fillStyle = 'rgba(17, 17, 27, .43)';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.beginPath();
  }
  for (let i = 0; i < triangles.length; i += 3) {
    if (!meshColor) ctx.beginPath();
    ctx.moveTo(...points[triangles[i]]);
    ctx.lineTo(...points[triangles[i + 1]]);
    ctx.lineTo(...points[triangles[i + 2]]);
    ctx.closePath();
    if (!meshColor) {
      const color = 'rgb(' + colors[i] + ',' + colors[i + 1] + ',' + colors[i + 2] + ')';
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.fill();
      ctx.stroke();
    }
  }
  if (meshColor) ctx.stroke();
}

export function closeMosaicBitmaps(result) {
  result?.adaptive.bitmap?.close();
  result?.uniform.bitmap?.close();
}
