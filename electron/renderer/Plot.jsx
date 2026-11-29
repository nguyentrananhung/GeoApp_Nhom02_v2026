import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { algorithms, plotBounds } from './geometry.js';
import { useGeoPalette } from './theme.js';

const width = 900;
const height = 550;
const scale = 4.65;
const originX = 218;
const originY = 499;
const screenX = x => originX + x * scale;
const screenY = y => originY - y * scale;
function polygon(path, points, close = true) {
  if (!points.length) return;
  path.moveTo(...points[0]);
  for (const point of points.slice(1)) path.lineTo(...point);
  if (close) path.closePath();
}

function drawGrid(ctx, palette) {
  ctx.fillStyle = palette.crust;
  ctx.fillRect(0, 0, width, height);
  const [left, bottom, right, top] = plotBounds;
  ctx.font = '12px system-ui';
  ctx.lineWidth = 1;
  const line = (x1, y1, x2, y2, axis) => {
    ctx.strokeStyle = axis ? palette.surface2 : palette.surface0;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  ctx.fillStyle = palette.subtext;
  ctx.textAlign = 'center';
  for (let x = -20; x <= 120; x += 20) {
    line(screenX(x), screenY(top), screenX(x), screenY(bottom), x === 0);
    ctx.fillText(x, screenX(x), screenY(bottom) + 22);
  }
  ctx.textAlign = 'right';
  for (let y = 0; y <= 100; y += 20) {
    line(screenX(left), screenY(y), screenX(right), screenY(y), y === 0);
    ctx.fillText(y, screenX(left) - 8, screenY(y) + 4);
  }
  ctx.strokeStyle = palette.surface2;
  ctx.strokeRect(screenX(left), screenY(top), (right - left) * scale, (top - bottom) * scale);
  ctx.fillText('x', 873, 538);
  ctx.fillText('y', 43, 15);
}

function drawTrace(ctx, trace, tracePaths, opacity, traceColors) {
  for (const { path, kind, fill } of tracePaths) {
    ctx.strokeStyle = traceColors[kind];
    ctx.lineWidth = kind === 'muted' ? .23 : .48;
    ctx.globalAlpha = kind === 'guide' || kind === 'removed' ? opacity : 1;
    ctx.setLineDash(kind === 'guide' || kind === 'removed' ? [1.3, .75] : []);
    if (fill) {
      ctx.fillStyle = `${traceColors.main}2d`;
      ctx.fill(path);
    }
    ctx.stroke(path);
  }
  ctx.setLineDash([1.3, .75]);
  ctx.strokeStyle = traceColors.guide;
  ctx.lineWidth = .34;
  ctx.globalAlpha = opacity;
  for (const { center, radius } of trace.circles ?? []) {
    ctx.beginPath();
    ctx.arc(...center, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const { point, kind } of trace.markers ?? []) {
    ctx.beginPath();
    ctx.arc(...point, 1.35, 0, Math.PI * 2);
    ctx.strokeStyle = traceColors[kind];
    ctx.lineWidth = .52;
    ctx.stroke();
  }
}

export function Plot({ points, result, stage = 0, layer = 'all', canvasRef, trace }) {
  const palette = useGeoPalette();
  const colors = [palette.peach, palette.blue, palette.teal, palette.mauve];
  const traceColors = {
    main: palette.teal, guide: palette.peach, active: palette.yellow,
    removed: palette.red, muted: palette.surface2,
  };
  const last = useRef(null);
  const [hover, setHover] = useState(null);
  const isTrace = Boolean(trace);
  const tracePaths = useMemo(() => (trace?.paths ?? []).map(({ points, kind, close = false, fill }) => {
    const path = new Path2D();
    polygon(path, points, close);
    return { path, kind, fill };
  }), [trace]);
  const paths = useMemo(() => {
    const [hull, mesh, dual, cells, sites] = Array.from({ length: 5 }, () => new Path2D());
    if (!isTrace) {
      polygon(hull, result.hull, result.hull.length > 2);
      if (result.hull.length > 2) result.mesh.render(mesh);
      result.dual.render(dual);
      result.cells.forEach(cell => polygon(cells, cell));
    }
    const radius = points.length > 200 ? .42 : .62;
    for (const [x, y] of points) {
      sites.moveTo(x + radius, y);
      sites.arc(x, y, radius, 0, Math.PI * 2);
    }
    return [hull, mesh, dual, cells, sites];
  }, [isTrace, points, result]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * density;
    canvas.height = height * density;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(density, 0, 0, density, 0, 0);
    const previous = last.current;
    last.current = { stage, layer, result, trace };
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches
      && (previous?.trace !== trace || previous?.layer !== layer || (previous?.result === result && stage > previous.stage));
    const start = performance.now();
    let frame;

    function draw(now) {
      drawGrid(ctx, palette);
      const progress = animate ? Math.min((now - start) / 240, 1) : 1;
      const opacity = 1 - (1 - progress) ** 3;
      ctx.save();
      ctx.translate(originX, originY);
      ctx.scale(scale, -scale);
      const [left, bottom, right, top] = plotBounds;
      ctx.beginPath();
      ctx.rect(left, bottom, right - left, top - bottom);
      ctx.clip();
      ctx.lineJoin = 'round';
      for (const index of [1, 2, 3, 0]) {
        if (index >= stage || (layer !== 'all' && layer !== String(index))) continue;
        const entering = index >= (previous?.stage ?? 0) || previous?.layer !== layer;
        ctx.globalAlpha = (entering ? opacity : 1) * (index === 1 ? .64 : 1);
        ctx.lineWidth = index === 0 ? .56 : .29;
        ctx.strokeStyle = colors[index];
        ctx.setLineDash(index === 3 ? [1.1, .8] : []);
        ctx.stroke(paths[index]);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = palette.text;
      ctx.fill(paths[4]);
      if (trace) drawTrace(ctx, trace, tracePaths, opacity, traceColors);
      ctx.restore();
      if (progress < 1) frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [canvasRef, layer, palette, paths, result, stage, trace, tracePaths]);

  function inspect(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) * width / rect.width - originX) / scale;
    const y = (originY - (event.clientY - rect.top) * height / rect.height) / scale;
    const index = result.mesh.find(x, y);
    const point = points[index];
    const nearby = point && Math.hypot(point[0] - x, point[1] - y) < 4;
    setHover(nearby ? { points, index } : null);
  }

  const point = hover?.points === points ? points[hover.index] : null;
  return <>
    <div className="plot">
      <canvas ref={canvasRef} onPointerMove={inspect} onPointerLeave={() => setHover(null)}
        role="img" aria-label={trace ? `Đồ thị ${points.length} điểm. ${trace.title}` : `Đồ thị tọa độ với ${points.length} điểm, bước ${stage} trên 4`} />
      {point && <span className="coordinates">x {point[0].toFixed(2)} · y {point[1].toFixed(2)}</span>}
    </div>
    <ul className="legend" aria-label="Chú giải">
      <li><i className="dot" /> Điểm</li>
      {trace ? <>
        <li><i style={{ color: traceColors.main }} /> Đang dựng</li>
        <li><i className="dash" style={{ color: traceColors.guide }} /> Đang xét</li>
        {(trace.paths?.some(path => path.kind === 'removed') || trace.markers?.some(marker => marker.kind === 'removed')) &&
          <li><i className="dash" style={{ color: traceColors.removed }} /> Loại hoặc đối chiếu</li>}
      </> : algorithms.map((name, index) => (layer === 'all' || layer === String(index)) &&
        <li key={name}><i className={index === 3 ? 'dash' : ''} style={{ color: colors[index] }} /> {name}</li>)}
    </ul>
  </>;
}
