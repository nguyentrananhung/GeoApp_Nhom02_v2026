import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { LeafletMap, tileErrorMessage, useMapBackground } from './LeafletMap.jsx';
import { analyzeStations, importCoverage, stationLimit } from './stationCoverage.js';
import { useGeoPalette } from './theme.js';
import './applicationDemos.css';

const sampleBoundary = [[
  [105.8400, 21.0100], [105.8460, 21.0100], [105.8460, 21.0145],
  [105.8443, 21.0145], [105.8443, 21.0151], [105.8400, 21.0151],
]];
const sampleStations = [[105.8406, 21.0106], [105.8406, 21.0145], [105.8421, 21.0122], [105.8454, 21.0141]];
const latLng = ([lon, lat]) => [lat, lon];
const meters = new Intl.NumberFormat('vi', { maximumFractionDigits: 1 });

function drawCells(map, rings, cells, id, palette) {
  const colors = [palette.blue, palette.green, palette.mauve, palette.teal, palette.peach, palette.red];
  const bounds = L.latLngBounds(rings[0].map(latLng));
  const northWest = map.project(bounds.getNorthWest(), 18);
  const size = map.project(bounds.getSouthEast(), 18).subtract(northWest);
  const svg = L.SVG.create('svg');
  svg.setAttribute('viewBox', '0 0 ' + size.x + ' ' + size.y);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const pathFor = points => 'M' + points.map(point => {
    const p = map.project(latLng(point), 18).subtract(northWest);
    return p.x + ',' + p.y;
  }).join('L') + 'Z';
  const clip = L.SVG.create('clipPath');
  clip.id = id;
  const border = L.SVG.create('path');
  border.setAttribute('d', rings.map(pathFor).join(' '));
  border.setAttribute('clip-rule', 'evenodd');
  clip.append(border);
  const defs = L.SVG.create('defs');
  defs.append(clip);
  svg.append(defs);
  const clipped = L.SVG.create('g');
  clipped.setAttribute('clip-path', 'url(#' + id + ')');
  for (const [index, polygon] of cells.entries()) {
    if (!polygon.length) continue;
    const region = L.SVG.create('path');
    const color = colors[index % colors.length];
    region.setAttribute('d', pathFor(polygon));
    region.setAttribute('fill', color);
    region.setAttribute('fill-opacity', '.24');
    region.setAttribute('stroke', color);
    region.setAttribute('stroke-opacity', '.7');
    region.setAttribute('stroke-width', '1.3');
    region.setAttribute('vector-effect', 'non-scaling-stroke');
    clipped.append(region);
  }
  svg.append(clipped);
  return L.svgOverlay(svg, bounds, { interactive: false });
}

export default function StationPlanner() {
  const palette = useGeoPalette();
  const [boundary, setBoundary] = useState(sampleBoundary);
  const [base, setBase] = useState(sampleStations);
  const [added, setAdded] = useState([]);
  const [placing, setPlacing] = useState(false);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const input = useRef(null);
  const map = useRef(null);
  const clipId = 'station-cells-' + useId().replace(/[^\w-]/g, '');
  const { onlineMap, toggleBackground, tileError, onTileError } = useMapBackground();
  const initial = useMemo(() => analyzeStations(base, boundary), [base, boundary]);
  const current = useMemo(() => added.length ? analyzeStations([...base, ...added], boundary) : initial,
    [base, added, boundary, initial]);
  const total = base.length + added.length;
  const canAdd = total < stationLimit;
  const improvement = initial.radius && current.radius != null
    ? Math.max(0, (1 - current.radius / initial.radius) * 100) : null;

  useEffect(() => {
    map.current.fitBounds(L.latLngBounds(boundary[0].map(latLng)), { padding: [30, 30], maxZoom: 18, animate: false });
  }, [boundary]);

  useEffect(() => {
    if (!placing) return;
    function cancel(event) {
      if (event.key === 'Escape') {
        setPlacing(false);
        setStatus('');
      }
    }
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [placing]);

  useEffect(() => {
    const layers = L.layerGroup().addTo(map.current);
    drawCells(map.current, boundary, current.cells, clipId, palette).addTo(layers);
    L.polygon(boundary.map(ring => ring.map(latLng)), {
      color: palette.subtext, weight: 1.5, fill: false, interactive: false,
    }).addTo(layers);

    if (current.point) {
      const target = latLng(current.point);
      L.circle(target, {
        radius: current.radius, color: palette.yellow, weight: 1.5, dashArray: '5 5',
        fillOpacity: 0.075, interactive: false,
      }).addTo(layers);
      L.circleMarker(target, {
        radius: 8, color: palette.crust, fillColor: palette.yellow, fillOpacity: 1, weight: 2,
      }).bindTooltip('Vị trí đề xuất').addTo(layers);
    }
    for (const site of base) {
      L.circleMarker(latLng(site), { radius: 5, fillColor: palette.blue, color: palette.crust, fillOpacity: 1, weight: 2 })
        .bindTooltip('Trạm hiện có').addTo(layers);
    }
    for (const site of added) {
      L.circleMarker(latLng(site), { radius: 6, fillColor: palette.green, color: palette.crust, fillOpacity: 1, weight: 2 })
        .bindTooltip('Trạm bổ sung').addTo(layers);
    }
    return () => layers.remove();
  }, [boundary, base, added, current, clipId, palette]);

  function addStation(point) {
    if (!canAdd) return;
    if ([...base, ...added].some(site => Math.hypot(site[0] - point[0], site[1] - point[1]) < 1e-8)) {
      setStatus('Đã có trạm tại vị trí này.');
      return;
    }
    if (total === 0) setBase([point]);
    else setAdded([...added, point]);
    setPlacing(false);
    setStatus('Đã thêm trạm và tính lại khoảng cách trên toàn vùng.');
  }

  async function loadFile(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setLoading(true);
    try {
      if (file.size > 5_000_000) throw new Error('Chọn tệp không quá 5 MB.');
      const imported = importCoverage(await file.text(), file.name);
      if (imported.boundary) setBoundary(imported.boundary);
      setBase(imported.stations);
      setAdded([]);
      setPlacing(false);
      setStatus(imported.stations.length ? 'Đã nhập ' + imported.stations.length + ' trạm.'
        : 'Đã nhập ranh giới. Nhập danh sách trạm hoặc thêm trạm trên bản đồ.');
    } catch (error) {
      setStatus(error instanceof SyntaxError ? 'Không đọc được GeoJSON.' : error.message);
    } finally {
      setLoading(false);
    }
  }

  return <section className="demo-page" aria-labelledby="station-title">
    <div className="demo-heading">
      <div className="intro">
        <h1 id="station-title">Tìm vị trí đặt trạm</h1>
        <p>Dùng Voronoi để tìm nơi xa trạm gần nhất trong ranh giới khảo sát.</p>
      </div>
      <div className="actions">
        <input ref={input} type="file" accept=".csv,.json,.geojson" aria-label="Tệp trạm hoặc ranh giới" hidden onChange={loadFile} />
        <button className="geo-button" disabled={loading} onClick={() => {
          setBoundary(sampleBoundary);
          setBase(sampleStations);
          setAdded([]);
          setPlacing(false);
          setStatus('');
        }}>Dùng mẫu khuôn viên</button>
        <button className="geo-button demo-primary" disabled={loading} onClick={() => input.current?.click()}>Nhập GeoJSON hoặc CSV</button>
      </div>
    </div>

    <div className="demo-workbench">
      <div className={'panel demo-viewport station-viewport' + (placing ? ' station-placing' : '')}>
        <LeafletMap mapRef={map} online={onlineMap} onTileError={onTileError} onMapClick={(lon, lat) => {
          if (!placing) return;
          if (current.contains([lon, lat])) addStation([lon, lat]);
          else setStatus('Chọn một điểm bên trong ranh giới.');
        }} />
        <div className="demo-map-bar">
          <div className="demo-legend">
            <span className="station-existing">Trạm hiện có</span><span className="station-added">Trạm bổ sung</span>
            <span className="station-gap">Vị trí đề xuất</span>
          </div>
          <button className="geo-button" onClick={toggleBackground} aria-pressed={onlineMap}>Nền OpenStreetMap</button>
        </div>
      </div>
      <aside className="panel demo-inspector" aria-label="Kết quả so sánh">
        <h2>Khoảng cách xa nhất</h2>
        <dl className="demo-metrics">
          <div><dt>Trước khi thêm</dt><dd>{initial.radius == null ? '—' : meters.format(initial.radius) + ' m'}</dd></div>
          <div><dt>Hiện tại</dt><dd>{current.radius == null ? '—' : meters.format(current.radius) + ' m'}</dd></div>
        </dl>
        {added.length > 0 && improvement !== null && <p className="demo-gain">Giảm {meters.format(improvement)}% so với ban đầu</p>}
        <div className="demo-inspector-actions">
          <button className="geo-button demo-primary" disabled={!current.point || !canAdd}
            onClick={() => addStation(current.point)}>Thêm trạm tại đây</button>
          <button className="geo-button" aria-pressed={placing} disabled={!canAdd} onClick={() => {
            setPlacing(!placing);
            setStatus(placing ? '' : 'Bấm vào bản đồ để thử một vị trí đặt trạm.');
          }}>{placing ? 'Hủy chọn trên bản đồ' : 'Thử vị trí khác'}</button>
          {added.length > 0 && <button className="geo-button" onClick={() => {
            setAdded(added.slice(0, -1));
            setStatus('Đã bỏ trạm bổ sung gần nhất.');
          }}>Hoàn tác thêm trạm</button>}
        </div>
        <p className="demo-caption">{total} trạm · Khoảng cách đường chim bay. Vòng vàng chạm trạm gần nhất và có thể vượt ra ngoài vùng.</p>
        {(status || !total || tileError) && <p className="demo-caption" role="status">
          {status || (!total ? 'Thêm ít nhất một trạm để tìm vị trí đề xuất.' : tileErrorMessage)}
        </p>}
      </aside>
    </div>
  </section>;
}
