import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { LeafletMap, tooltipText, defaultOnlineTiles } from './LeafletMap.jsx';
import { useCurrentLocation } from './currentLocation.js';
import { runGeoAnalysis } from './mapAnalysis.js';
import { exportSpatialAnalysis, importSpatialPoints, pointLimit, scenarios } from './spatialData.js';

const formatNumber = new Intl.NumberFormat('vi', { maximumFractionDigits: 2 });
const fmtArea = value => value < 10_000 ? `${formatNumber.format(value)} m²` : `${formatNumber.format(value / 1e6)} km²`;
const fmtDistance = value => value < 1000 ? `${formatNumber.format(value)} m` : `${formatNumber.format(value / 1000)} km`;
const latLng = ([lon, lat]) => [lat, lon];
const areaBounds = area => [[area.minLat, area.minLon], [area.maxLat, area.maxLon]];
const colors = { markers: '#163a42', hull: '#af581f', delaunay: '#415eac', voronoi: '#087066', area: '#747c88' };
const layerItems = [
  ['markers', 'Điểm dữ liệu'], ['voronoi', 'Voronoi'], ['delaunay', 'Delaunay'], ['hull', 'Bao lồi'], ['area', 'Vùng phân tích'],
];
const initialLayers = { markers: true, area: true, hull: false, delaunay: false, voronoi: true };
const modes = [['pan', 'Di chuyển'], ['add', 'Thêm điểm'], ['area', 'Vẽ vùng']];
const workspaceKey = 'geoapp.spatial-workspace.v1';

function initialWorkspace() {
  const fallback = { scenarioId: scenarios[0].id, points: scenarios[0].points,
    source: 'Mẫu Hà Nội', area: scenarios[0].area, group: '', show: initialLayers };
  try {
    const saved = JSON.parse(localStorage.getItem(workspaceKey));
    return Array.isArray(saved?.points) ? { ...fallback, ...saved } : fallback;
  } catch {
    return fallback;
  }
}

export default function MapAnalysis() {
  const mapRef = useRef(null);
  const fileRef = useRef(null);
  const { locating, locate } = useCurrentLocation();
  const [currentPosition, setCurrentPosition] = useState(null);
  const [workspace] = useState(initialWorkspace);
  const [scenario, setScenario] = useState(() => scenarios.find(item => item.id === workspace.scenarioId) ?? scenarios[0]);
  const [points, setPoints] = useState(workspace.points);
  const [source, setSource] = useState(workspace.source);
  const [group, setGroup] = useState(workspace.group);
  const [mode, setMode] = useState('pan');
  const [area, setArea] = useState(workspace.area);
  const [corner, setCorner] = useState(null);
  const [result, setResult] = useState(() => {
    const initialPoints = workspace.points.filter(p => !workspace.group || p.category === workspace.group);
    if (!initialPoints.length) return null;
    try {
      return runGeoAnalysis(initialPoints, workspace.area);
    } catch {
      return null;
    }
  });
  const [show, setShow] = useState(workspace.show);
  const [cellSelection, setCellSelection] = useState(null);
  const [tab, setTab] = useState('analysis');
  const [onlineMap, setOnlineMap] = useState(defaultOnlineTiles);
  const [tileError, setTileError] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const groups = useMemo(() => [...new Set(points.map(p => p.category))], [points]);
  const activePoints = useMemo(() => group ? points.filter(p => p.category === group) : points, [points, group]);
  const selectedCell = cellSelection && cellSelection.result === result && show.voronoi && scenario.layer === 'voronoi'
    ? cellSelection.cell : null;

  useEffect(() => {
    try {
      localStorage.setItem(workspaceKey, JSON.stringify({ points, source, area, group, show, scenarioId: scenario.id }));
    } catch {
      // The workspace can still be exported when local storage is unavailable.
    }
  }, [points, source, area, group, show, scenario.id]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layer = L.layerGroup().addTo(map);

    if (show.area && area) {
      L.rectangle(areaBounds(area), { color: colors.area, weight: 1, dashArray: '5 5', fill: false }).addTo(layer);
    }
    if (result) {
      if (show.voronoi) {
        const fills = ['#13a595', '#76c2b6', '#447f93', '#a4cfa1', '#367d72', '#8bb1c2'];
        result.voronoiCells.forEach((cell, index) => {
          const selected = selectedCell === cell;
          const polygon = L.polygon(cell.polygon.map(latLng), {
            color: colors.voronoi, weight: selected ? 4 : 2,
            fillColor: fills[index % fills.length], fillOpacity: selected ? 0.55 : 0.26,
          }).bindTooltip(tooltipText(`${cell.label} · ${fmtArea(cell.areaSquareMeters)}`), { sticky: true }).addTo(layer);
          if (scenario.layer === 'voronoi' && mode === 'pan') {
            polygon.on('click', () => setCellSelection({ result, cell }));
          }
        });
      }
      if (show.delaunay) {
        L.polyline(result.delaunayEdges.map(edge => edge.map(latLng)), { color: colors.delaunay, weight: 2 }).addTo(layer);
        if (scenario.layer === 'delaunay' && result.longestDelaunayEdge) {
          L.polyline(result.longestDelaunayEdge.map(latLng), { color: '#77509a', weight: 5 })
            .bindTooltip(tooltipText(`Cạnh dài nhất · ${fmtDistance(result.longestDelaunayEdgeMeters)}`)).addTo(layer);
        }
      }
      if (show.hull && result.hull.length >= 2) {
        const line = result.hull.length === 2 ? L.polyline : L.polygon;
        line(result.hull.map(latLng), { color: colors.hull, weight: 3, fillOpacity: 0.08 }).addTo(layer);
      }
    }
    if (show.markers) {
      for (const point of activePoints) {
        L.circleMarker(latLng(point.lonLat), {
          radius: 5, color: '#fff', weight: 2, fillColor: colors.markers, fillOpacity: 1,
        }).bindTooltip(tooltipText(point.label)).addTo(layer);
      }
    }
    if (corner) L.circleMarker(latLng(corner), { color: colors.hull, radius: 5 }).addTo(layer);
    if (currentPosition) {
      const { latitude, longitude, accuracy } = currentPosition;
      const label = accuracy === null ? 'Vị trí của bạn' : `Vị trí của bạn · Độ chính xác khoảng ${fmtDistance(accuracy)}`;
      L.circleMarker([latitude, longitude], { radius: 8, color: '#fff', weight: 3, fillColor: '#1763a8', fillOpacity: 1 })
        .bindTooltip(tooltipText(label)).addTo(layer);
    }
    return () => layer.remove();
  }, [activePoints, area, corner, currentPosition, mode, result, scenario.layer, selectedCell, show]);

  useEffect(() => {
    frame(workspace.points, workspace.area);
  }, []);

  function frame(dataset = activePoints, boundary = area) {
    const coordinates = [...dataset.map(p => latLng(p.lonLat)), ...(boundary ? areaBounds(boundary) : [])];
    if (coordinates.length) mapRef.current?.fitBounds(coordinates, { padding: [24, 24], maxZoom: 15, animate: false });
  }

  function locateUser() {
    setStatus('Đang lấy vị trí hiện tại…');
    void locate(position => {
      setCurrentPosition(position);
      const map = mapRef.current;
      map?.setView([position.latitude, position.longitude], Math.max(map.getZoom(), 14), { animate: false });
      setStatus('Đã đưa bản đồ đến vị trí hiện tại.');
    }, setStatus);
  }

  function updateArea(next) {
    if (!(next.minLon < next.maxLon && next.minLat < next.maxLat) || next.minLat < -80 || next.maxLat > 84 ||
        next.minLon < -180 || next.maxLon > 180) {
      setStatus('Chọn một vùng có diện tích dương trong phạm vi tọa độ được hỗ trợ.');
      return;
    }
    setArea(next);
    setResult(null);
    setStatus('Vùng phân tích đã thay đổi. Bấm Chạy phân tích để cập nhật.');
  }

  function onMapClick(lon, lat) {
    if (mode === 'pan') return;
    const normalized = L.latLng(lat, lon).wrap();
    lon = normalized.lng;
    if (lat < -80 || lat > 84) {
      setStatus('Chọn vị trí trong phạm vi vĩ độ −80 đến 84.');
      return;
    }
    if (mode === 'add') {
      if (points.length >= pointLimit) {
        setStatus(`Bộ dữ liệu đã đạt giới hạn ${pointLimit} điểm.`);
        return;
      }
      setPoints(current => [...current, {
        id: crypto.randomUUID(), lonLat: [lon, lat], category: group || 'Điểm thủ công', label: `Điểm ${current.length + 1}`,
      }]);
      setResult(null);
      setStatus('Đã thêm điểm. Bấm Chạy phân tích để cập nhật.');
    } else if (!corner) {
      setCorner([lon, lat]);
      setStatus('Chọn góc đối diện để hoàn thành vùng phân tích.');
    } else {
      updateArea({ minLon: Math.min(corner[0], lon), maxLon: Math.max(corner[0], lon),
        minLat: Math.min(corner[1], lat), maxLat: Math.max(corner[1], lat) });
      setCorner(null);
    }
  }

  function loadDemo(next = scenario) {
    setScenario(next);
    setPoints(next.points);
    setSource('Mẫu Hà Nội');
    setGroup('');
    setArea(next.area);
    setCorner(null);
    setMode('pan');
    setShow({ ...initialLayers, voronoi: false, [next.layer]: true });
    setResult(runGeoAnalysis(next.points, next.area));
    setStatus(`Đã nạp ${next.points.length} điểm mẫu cho “${next.name}”.`);
    frame(next.points, next.area);
  }

  async function importFile(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 5_000_000) throw new Error('Chọn tệp dưới 5 MB.');
      const imported = importSpatialPoints(await file.text(), file.name);
      setPoints(imported.points);
      setSource(file.name);
      setGroup('');
      setArea(null);
      setCorner(null);
      setResult(null);
      setTab('data');
      setStatus(`Đã nhập ${imported.points.length} điểm.${imported.ignored ? ` Bỏ qua ${imported.ignored} đối tượng không phải điểm.` : ''}`);
      frame(imported.points, null);
    } catch (error) {
      setStatus(`Không thể nhập tệp. ${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  function run() {
    try {
      const next = runGeoAnalysis(activePoints, area);
      setResult(next);
      setStatus(`Đã phân tích ${next.uniqueCount} điểm duy nhất trong ${formatNumber.format(next.elapsedMs)} ms.`);
    } catch (error) {
      setStatus(error.message);
    }
  }

  function useViewport() {
    const bounds = mapRef.current?.getBounds();
    if (!bounds) return;
    updateArea({ minLon: bounds.getWest(), minLat: bounds.getSouth(), maxLon: bounds.getEast(), maxLat: bounds.getNorth() });
    setCorner(null);
  }

  function exportFile() {
    const data = exportSpatialAnalysis(activePoints, result);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/geo+json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'geoapp-phan-tich.geojson';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function removePoint(id) {
    const next = points.filter(point => point.id !== id);
    setPoints(next);
    if (group && !next.some(point => point.category === group)) setGroup('');
    setResult(null);
    setStatus('Đã xóa điểm khỏi bộ dữ liệu.');
  }

  const largestCell = result?.voronoiCells.reduce((largest, cell) =>
    !largest || cell.areaSquareMeters > largest.areaSquareMeters ? cell : largest, null);

  return <section className="spatial-page" aria-labelledby="map-title">
    <div className="spatial-heading">
      <div>
        <h1 id="map-title">Phân tích không gian</h1>
        <p>Khảo sát vùng phục vụ, phạm vi phân bố và lưới tam giác từ dữ liệu điểm.</p>
      </div>
      <div className="spatial-actions">
        <input type="file" ref={fileRef} hidden accept=".csv,.geojson,.json" onChange={importFile} />
        <button className="geo-button" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? 'Đang đọc tệp…' : 'Nhập dữ liệu'}</button>
        <button className="geo-button" onClick={exportFile} disabled={!activePoints.length}>Xuất GeoJSON</button>
      </div>
    </div>

    <div className="spatial-grid">
      <article className="map-card" aria-label="Không gian bản đồ">
        <div className="map-toolbar">
          <div className="map-tools" aria-label="Công cụ bản đồ">
            {modes.map(([key, name]) => <button key={key} aria-pressed={mode === key} onClick={() => {
              setMode(key);
              setCorner(null);
            }}>{name}</button>)}
          </div>
          <div className="map-tools">
            <button onClick={locateUser} disabled={locating}>{locating ? 'Đang định vị…' : 'Vị trí hiện tại'}</button>
            <button onClick={() => frame()} disabled={!activePoints.length && !area}>Về vùng dữ liệu</button>
            <button aria-pressed={onlineMap} onClick={() => { setOnlineMap(value => !value); setTileError(false); }}>
              {onlineMap ? 'Nền OSM' : 'Nền lưới'}
            </button>
          </div>
        </div>
        <div className={`spatial-map mode-${mode}`}>
          <LeafletMap mapRef={mapRef} online={onlineMap} onTileError={() => setTileError(true)} onMapClick={onMapClick} />
          {tileError && onlineMap && <p className="map-message">Không tải được nền OSM. Các lớp phân tích vẫn hoạt động.</p>}
          {!activePoints.length && <p className="map-message">Nhập CSV, GeoJSON hoặc thêm điểm trên bản đồ.</p>}
        </div>
        <div className="map-layers" aria-label="Lớp bản đồ">
          {layerItems.map(([key, name]) => <button key={key} aria-pressed={show[key]} onClick={() => setShow(old => ({ ...old, [key]: !old[key] }))}>
            <i style={{ backgroundColor: colors[key] }} />{name}
          </button>)}
        </div>
      </article>

      <aside className="spatial-inspector" aria-label="Điều khiển và kết quả">
        <div className="inspector-tabs" role="group" aria-label="Bảng điều khiển">
          <button aria-pressed={tab === 'analysis'} onClick={() => setTab('analysis')}>Phân tích</button>
          <button aria-pressed={tab === 'data'} onClick={() => setTab('data')}>Dữ liệu <span>{points.length}</span></button>
        </div>
        <div className="inspector-body">
          {tab === 'analysis' ? <>
            <h2>Bài toán ứng dụng</h2>
            <div className="scenario-list">
              {scenarios.map(item => <button key={item.id} aria-pressed={scenario.id === item.id} onClick={() => {
                setScenario(item);
                setShow(old => ({ ...old, hull: false, delaunay: false, voronoi: false, [item.layer]: true }));
              }}>
                <span>{item.name}</span><small>{item.algorithm}</small>
              </button>)}
            </div>
            <p className="scenario-description">{scenario.description}</p>
            <p className="scenario-example">{scenario.application}</p>
            <button className="geo-button sample-button" onClick={() => loadDemo()} disabled={busy}>Nạp mẫu cho bài toán</button>
            <div className="area-actions">
              <button className="text-action" onClick={useViewport}>Dùng khung nhìn</button>
              {area && <button className="text-action" onClick={() => { setArea(null); setResult(null); }}>Bỏ giới hạn vùng</button>}
            </div>
            <div className="spatial-metrics">
              <div><span>Ô Voronoi</span><strong>{result?.voronoiCells.length ?? '—'}</strong></div>
              <div><span>Tam giác</span><strong>{result?.delaunayTriangleCount ?? '—'}</strong></div>
              <div><span>Bao lồi</span><strong>{result ? fmtArea(result.hullAreaSquareMeters) : '—'}</strong></div>
            </div>
            {result?.warning && <p className="spatial-note">{result.warning}</p>}
            {result?.uniqueCount === 1 && <p className="spatial-note">Một điểm duy nhất nhận toàn bộ vùng Voronoi đang xét.</p>}
            {result?.uniqueCount === 2 && <p className="spatial-note">Đường trung trực chia vùng theo điểm gần nhất.</p>}
            {largestCell && scenario.layer === 'voronoi' && <p className="spatial-note">{selectedCell
              ? <>Ô đang chọn thuộc <strong>{selectedCell.label}</strong> · {fmtArea(selectedCell.areaSquareMeters)}.</>
              : <>Ô lớn nhất thuộc <strong>{largestCell.label}</strong> · {fmtArea(largestCell.areaSquareMeters)}.
                {show.voronoi && mode === 'pan' && ' Chọn một ô trên bản đồ để xem diện tích.'}</>}
            </p>}
            {result?.longestDelaunayEdgeMeters > 0 && scenario.layer === 'delaunay' &&
              <p className="spatial-note">Cạnh Delaunay dài nhất (màu tím) · {fmtDistance(result.longestDelaunayEdgeMeters)}.</p>}
            {result && scenario.layer === 'hull' && <p className="spatial-note">
              {result.hull.length}/{result.uniqueCount} điểm là đỉnh bao lồi.
              {result.hullPerimeterMeters > 0 && ` Chu vi ${fmtDistance(result.hullPerimeterMeters)}.`}
            </p>}
          </> : <>
            <h2>Điểm dữ liệu</h2>
            <p className="dataset-source" title={source}>{source} · {activePoints.length}/{points.length} điểm đang xét</p>
            <label htmlFor="point-group">Lọc theo nhóm</label>
            <select id="point-group" value={group} onChange={event => {
              setGroup(event.target.value);
              setResult(null);
              setStatus('Đã đổi nhóm. Bấm Chạy phân tích để cập nhật.');
            }}>
              <option value="">Tất cả các nhóm</option>
              {groups.map(category => <option key={category}>{category}</option>)}
            </select>
            <ul className="data-points">
              {activePoints.map(point => <li key={point.id}>
                <button className="point-focus" onClick={() => mapRef.current?.panTo(latLng(point.lonLat), { animate: false })}>
                  <strong>{point.label}</strong>
                  <small>{point.lonLat.map(value => value.toFixed(5)).join(', ')}</small>
                </button>
                <button className="text-action" aria-label={`Xóa ${point.label}`} onClick={() => removePoint(point.id)}>Xóa</button>
              </li>)}
            </ul>
            {!activePoints.length && <p className="spatial-note">Chưa có điểm trong bộ dữ liệu.</p>}
            <p className="spatial-note">CSV dùng cột longitude, latitude và tùy chọn label, category. GeoJSON dùng các đối tượng Point.</p>
          </>}
        </div>
        <div className="inspector-footer">
          <button className="geo-button geo-primary" disabled={!activePoints.length || busy} onClick={run}>Chạy phân tích</button>
          <p role="status">{status || 'Chọn một lớp trên bản đồ để xem kết quả.'}</p>
        </div>
      </aside>
    </div>
    <footer className="spatial-footer">
      <span>{activePoints.length}/{points.length} điểm đang xét</span>
      <span>{result?.crsCode ?? 'WGS84'} · {area ? 'Có vùng phân tích' : 'Vùng tự động theo điểm'}</span>
      <span>{onlineMap ? 'Nền OpenStreetMap' : 'Nền lưới ngoại tuyến'}</span>
    </footer>
  </section>;
}
