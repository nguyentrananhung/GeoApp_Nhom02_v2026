import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { LeafletMap, tileErrorMessage, tooltipText, useMapBackground } from './LeafletMap.jsx';
import { useCurrentLocation } from './currentLocation.js';
import { runGeoAnalysis } from './mapAnalysis.js';
import { exportSpatialAnalysis, importSpatialPoints, pointLimit, scenarios } from './spatialData.js';
import { useGeoPalette } from './theme.js';
import BinarySwitch from './BinarySwitch.jsx';

const formatNumber = new Intl.NumberFormat('vi', { maximumFractionDigits: 2 });
const fmtArea = value => value < 10_000 ? `${formatNumber.format(value)} m²` : `${formatNumber.format(value / 1e6)} km²`;
const fmtDistance = value => value < 1000 ? `${formatNumber.format(value)} m` : `${formatNumber.format(value / 1000)} km`;
const latLng = ([lon, lat]) => [lat, lon];
const areaBounds = area => [[area.minLat, area.minLon], [area.maxLat, area.maxLon]];
const areaFromCorners = ([lon1, lat1], [lon2, lat2]) => ({
  minLon: Math.min(lon1, lon2), minLat: Math.min(lat1, lat2),
  maxLon: Math.max(lon1, lon2), maxLat: Math.max(lat1, lat2),
});
const layerItems = [
  ['markers', 'Điểm dữ liệu'], ['voronoi', 'Voronoi'], ['delaunay', 'Delaunay'], ['hull', 'Bao lồi'], ['area', 'Vùng phân tích'],
];
const initialLayers = { markers: true, area: true, hull: false, delaunay: false, voronoi: true };
const modes = [['pan', 'Di chuyển'], ['add', 'Thêm điểm']];
const workspaceKey = 'geoapp.spatial-workspace.v1';
const sampleSource = 'Mẫu Hà Nội';

function initialWorkspace() {
  const fallback = { scenarioId: scenarios[0].id, points: scenarios[0].points,
    source: sampleSource, area: null, group: '', show: initialLayers };
  try {
    const saved = JSON.parse(localStorage.getItem(workspaceKey));
    if (!Array.isArray(saved?.points)) return fallback;
    // Older workspaces saved the demo viewport as a fixed Voronoi boundary.
    const demo = scenarios.find(item => item.id === saved.scenarioId);
    if (saved.version === undefined && saved.source === fallback.source && demo &&
        Object.entries(demo.area).every(([key, value]) => saved.area?.[key] === value)) {
      saved.area = null;
    }
    return { ...fallback, ...saved };
  } catch {
    return fallback;
  }
}

export default function MapAnalysis() {
  const palette = useGeoPalette();
  const colors = useMemo(() => ({
    markers: palette.text, hull: palette.peach, delaunay: palette.blue, voronoi: palette.teal, area: palette.subtext,
  }), [palette]);
  const mapRef = useRef(null);
  const fileRef = useRef(null);
  const resetDialogRef = useRef(null);
  const { locating, locate, cancelLocation } = useCurrentLocation();
  const [currentPosition, setCurrentPosition] = useState(null);
  const [workspace] = useState(initialWorkspace);
  const [scenario, setScenario] = useState(() => scenarios.find(item => item.id === workspace.scenarioId) ?? scenarios[0]);
  const [points, setPoints] = useState(workspace.points);
  const [source, setSource] = useState(workspace.source);
  const [group, setGroup] = useState(workspace.group);
  const [mode, setMode] = useState('pan');
  const [mapExpanded, setMapExpanded] = useState(false);
  const [area, setArea] = useState(workspace.area);
  const [corner, setCorner] = useState(null);
  const [areaError, setAreaError] = useState('');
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
  const { onlineMap, tileError, toggleBackground, resetBackground, onTileError } = useMapBackground();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const groups = useMemo(() => [...new Set(points.map(p => p.category))], [points]);
  const activePoints = useMemo(() => group ? points.filter(p => p.category === group) : points, [points, group]);
  const selectedCell = cellSelection && cellSelection.result === result && show.voronoi && scenario.layer === 'voronoi'
    ? cellSelection.cell : null;

  useEffect(() => {
    try {
      localStorage.setItem(workspaceKey, JSON.stringify({ version: 2, points, source, area, group, show, scenarioId: scenario.id }));
    } catch {
      // The workspace can still be exported when local storage is unavailable.
    }
  }, [points, source, area, group, show, scenario.id]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layer = L.layerGroup().addTo(map);

    const voronoiFills = [palette.teal, palette.blue, palette.green, palette.lavender, palette.mauve, palette.peach];

    if (result) {
      if (show.voronoi) {
        result.voronoiCells.forEach((cell, index) => {
          const selected = selectedCell === cell;
          const polygon = L.polygon(cell.polygon.map(latLng), {
            color: colors.voronoi, weight: selected ? 4 : 2,
            fillColor: voronoiFills[index % voronoiFills.length], fillOpacity: selected ? 0.46 : 0.18,
            className: selected ? 'selected-voronoi-cell' : undefined,
          }).bindTooltip(tooltipText(`${cell.label} · ${fmtArea(cell.areaSquareMeters)}`), { sticky: true }).addTo(layer);
          if (scenario.layer === 'voronoi' && mode === 'pan') {
            polygon.on('click', () => setCellSelection({ result, cell }));
          }
        });
      }
      if (show.delaunay) {
        L.polyline(result.delaunayEdges.map(edge => edge.map(latLng)), { color: colors.delaunay, weight: 2 }).addTo(layer);
        if (scenario.layer === 'delaunay' && result.longestDelaunayEdge) {
          L.polyline(result.longestDelaunayEdge.map(latLng), { color: palette.mauve, weight: 5 })
            .bindTooltip(tooltipText(`Cạnh dài nhất · ${fmtDistance(result.longestDelaunayEdgeMeters)}`)).addTo(layer);
        }
      }
      if (show.hull && result.hull.length >= 2) {
        const line = result.hull.length === 2 ? L.polyline : L.polygon;
        line(result.hull.map(latLng), { color: colors.hull, weight: 3, fillOpacity: 0.08 }).addTo(layer);
      }
    }
    if (show.area && area) {
      L.rectangle(areaBounds(area), {
        color: colors.area, weight: 2, dashArray: '6 5', fill: false,
        interactive: false, className: 'analysis-area-outline',
      }).addTo(layer);
    }
    if (show.markers) {
      for (const point of activePoints) {
        L.circleMarker(latLng(point.lonLat), {
          radius: 5, color: palette.crust, weight: 2, fillColor: colors.markers, fillOpacity: 1,
        }).bindTooltip(tooltipText(point.label)).addTo(layer);
      }
    }
    if (currentPosition) {
      const { latitude, longitude, accuracy, manual } = currentPosition;
      const locationLabel = manual ? 'Vị trí đã chọn' : 'Vị trí của bạn';
      const label = accuracy === null ? locationLabel : `${locationLabel} · Độ chính xác khoảng ${fmtDistance(accuracy)}`;
      L.circleMarker([latitude, longitude], { radius: 8, color: palette.crust, weight: 3, fillColor: palette.yellow, fillOpacity: 1 })
        .bindTooltip(tooltipText(label)).addTo(layer);
    }
    return () => layer.remove();
  }, [activePoints, area, colors, currentPosition, mode, palette, result, scenario.layer, selectedCell, show]);

  useEffect(() => {
    if (mode === 'pan') return;
    function onEscape(event) {
      if (event.key !== 'Escape' || resetDialogRef.current?.open) return;
      cancelAreaDrawing();
      if (mode !== 'area') setStatus('Đã trở về chế độ di chuyển.');
    }
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (mode !== 'area' || !corner || !map) return;

    const anchor = L.circleMarker(latLng(corner), { color: palette.lavender, radius: 5, interactive: false }).addTo(map);
    const preview = L.rectangle([latLng(corner), latLng(corner)], {
      color: palette.lavender, weight: 2, dashArray: '5 5', fillOpacity: 0.16,
      interactive: false, className: 'area-draft-outline',
    });

    function movePreview({ latlng }) {
      const { lat, lng } = latlng.wrap();
      preview.setBounds(areaBounds(areaFromCorners(corner, [lng, lat]))).addTo(map);
    }
    function hidePreview() { preview.remove(); }

    map.on('mousemove', movePreview).on('mouseout', hidePreview);
    return () => {
      map.off('mousemove', movePreview).off('mouseout', hidePreview);
      preview.remove();
      anchor.remove();
    };
  }, [mode, corner, palette]);

  useEffect(() => {
    frame(workspace.points, workspace.area ?? (workspace.source === sampleSource ? scenario.area : null));
  }, []);

  function frame(dataset = activePoints, boundary = area) {
    const coordinates = [...dataset.map(p => latLng(p.lonLat)), ...(boundary ? areaBounds(boundary) : [])];
    if (coordinates.length) mapRef.current?.fitBounds(coordinates, { padding: [24, 24], maxZoom: 15, animate: false });
  }

  function locateUser() {
    if (mode === 'area') cancelAreaDrawing();
    setStatus('Đang lấy vị trí hiện tại…');
    void locate(position => {
      setCurrentPosition(position);
      const map = mapRef.current;
      map?.setView([position.latitude, position.longitude], Math.max(map.getZoom(), 14), { animate: false });
      setStatus('Đã đưa bản đồ đến vị trí hiện tại.');
    }, message => {
      setMode('locate');
      setCorner(null);
      setStatus(`${message} Bấm trên bản đồ để chọn vị trí.`);
    });
  }

  function startAreaDrawing() {
    cancelLocation();
    setMode('area');
    setCorner(null);
    setAreaError('');
  }

  function cancelAreaDrawing() {
    setMode('pan');
    setCorner(null);
    setAreaError('');
  }

  function applyArea(next, message) {
    if (next && (!(next.minLon < next.maxLon && next.minLat < next.maxLat) || next.minLat < -80 || next.maxLat > 84 ||
        next.minLon < -180 || next.maxLon > 180)) {
      setAreaError('Vùng cần có chiều rộng, chiều cao dương và nằm trong phạm vi tọa độ hỗ trợ.');
      return;
    }
    cancelAreaDrawing();
    setArea(next);
    if (next) setShow(layers => ({ ...layers, area: true }));
    analyze(next, message);
  }

  function onMapClick(lon, lat) {
    if (mode === 'pan') return;
    const normalized = L.latLng(lat, lon).wrap();
    lon = normalized.lng;
    if (lat < -80 || lat > 84) {
      setStatus('Chọn vị trí trong phạm vi vĩ độ −80 đến 84.');
      return;
    }
    if (mode === 'locate') {
      setCurrentPosition({ latitude: lat, longitude: lon, accuracy: null, manual: true });
      setMode('pan');
      setStatus('Đã đánh dấu vị trí đã chọn.');
    } else if (mode === 'add') {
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
      setAreaError('');
    } else {
      applyArea(areaFromCorners(corner, [lon, lat]), 'Đã áp dụng vùng đã vẽ.');
    }
  }

  function loadDemo(next = scenario) {
    setScenario(next);
    setPoints(next.points);
    setSource(sampleSource);
    setGroup('');
    setArea(null);
    cancelAreaDrawing();
    setShow({ ...initialLayers, voronoi: false, [next.layer]: true });
    setResult(runGeoAnalysis(next.points, null));
    setStatus(`Đã nạp ${next.points.length} điểm mẫu cho “${next.name}”.`);
    frame(next.points, next.area);
  }

  function resetWorkspace() {
    cancelLocation();
    loadDemo(scenarios[0]);
    resetBackground();
    setCurrentPosition(null);
    setCellSelection(null);
    setMapExpanded(false);
    setTab('analysis');
    setStatus('Đã khôi phục không gian làm việc mặc định.');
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
      cancelAreaDrawing();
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

  function analyze(boundary, message = '') {
    try {
      const next = activePoints.length ? runGeoAnalysis(activePoints, boundary) : null;
      setResult(next);
      setCellSelection(null);
      if (!next) {
        setStatus(message);
        return;
      }
      setShow(layers => layers.hull || layers.delaunay || layers.voronoi ? layers : { ...layers, [scenario.layer]: true });
      const summary = `Đã phân tích ${next.uniqueCount} điểm duy nhất trong ${formatNumber.format(next.elapsedMs)} ms.`;
      setStatus(message ? `${message} ${summary}` : summary);
    } catch (error) {
      setResult(null);
      setStatus(error.message);
    }
  }

  function useViewport() {
    const bounds = mapRef.current?.getBounds();
    if (!bounds) return;
    applyArea(areaFromCorners([bounds.getWest(), bounds.getSouth()], [bounds.getEast(), bounds.getNorth()]),
      'Đã dùng khung nhìn làm vùng cố định.');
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

  function changeGroup(next) {
    setGroup(next);
    setResult(null);
    setStatus('Đã đổi nhóm. Bấm Chạy phân tích để cập nhật.');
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
  const drawingArea = mode === 'area';
  const areaDescription = drawingArea
    ? (corner ? 'Bấm góc đối diện để áp dụng.' : 'Bấm góc thứ nhất trên bản đồ.')
    : (area ? 'Vùng cố định' : 'Tự động theo tập điểm');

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
        <button className="geo-button workspace-reset" aria-haspopup="dialog" disabled={busy} onClick={() => {
          resetDialogRef.current.returnValue = '';
          resetDialogRef.current.showModal();
        }}>Đặt lại mặc định</button>
      </div>
    </div>
    <dialog ref={resetDialogRef} className="reset-dialog" aria-labelledby="reset-title" aria-describedby="reset-description"
      onClose={event => { if (event.currentTarget.returnValue === 'reset') resetWorkspace(); }}>
      <h2 id="reset-title">Đặt lại không gian làm việc</h2>
      <p id="reset-description">Bộ điểm hiện tại sẽ được thay bằng mẫu Hà Nội. GeoApp sẽ khôi phục vùng tự động, lớp bản đồ, bộ lọc và nền mặc định.</p>
      <form method="dialog" className="reset-actions">
        <button className="geo-button" value="cancel" autoFocus>Hủy</button>
        <button className="geo-button geo-danger" value="reset">Đặt lại</button>
      </form>
    </dialog>

    <div className="spatial-grid map-layout" data-map-expanded={mapExpanded}>
      <article className="map-card" aria-label="Không gian bản đồ">
        <div className="map-toolbar">
          <div className="map-tools" aria-label="Công cụ bản đồ">
            {modes.map(([key, name]) => <button key={key} aria-pressed={mode === key} onClick={() => {
              cancelAreaDrawing();
              setMode(key);
            }}>{name}</button>)}
          </div>
          <div className="map-tools">
            <button onClick={locateUser} disabled={locating}>{locating ? 'Đang định vị…' : 'Vị trí hiện tại'}</button>
            <button onClick={() => frame()} disabled={!activePoints.length && !area}>Về vùng dữ liệu</button>
            <button aria-pressed={onlineMap} onClick={toggleBackground}>
              Nền OpenStreetMap
            </button>
            <button className="map-size" aria-expanded={mapExpanded} onClick={() => setMapExpanded(value => !value)}>
              {mapExpanded ? 'Thu gọn bản đồ' : 'Mở rộng bản đồ'}
            </button>
            {mapExpanded && <button className="map-action-primary" disabled={!activePoints.length || busy}
              onClick={() => analyze(area)}>Chạy phân tích</button>}
          </div>
        </div>
        <section className="region-strip" aria-labelledby="region-title" data-drawing={drawingArea}>
          <div className="region-summary">
            <h2 id="region-title">Vùng Voronoi</h2>
            <p role="status">{areaError || areaDescription}</p>
          </div>
          <div className="map-tools region-actions">
            {drawingArea ? <button onClick={cancelAreaDrawing}>Hủy vẽ <kbd>Esc</kbd></button>
              : <button className="region-draw" onClick={startAreaDrawing} disabled={busy}>Vẽ vùng</button>}
            <button onClick={useViewport} disabled={busy}>Dùng khung nhìn</button>
            <button onClick={() => applyArea(null, 'Đã chuyển sang vùng tự động.')} disabled={!area || busy}>Bỏ giới hạn vùng</button>
          </div>
        </section>
        {mapExpanded && status && <p className="expanded-map-status" role="status">{status}</p>}
        <div className="map-layers" role="group" aria-label="Lớp bản đồ">
          {layerItems.map(([key, name]) => <button key={key} aria-pressed={Boolean(show[key] && (key !== 'area' || area))}
            disabled={key === 'area' && !area} onClick={() => setShow(old => ({ ...old, [key]: !old[key] }))}>
            <i style={{ backgroundColor: colors[key] }} />{name}
          </button>)}
        </div>
        <div className={`spatial-map mode-${mode}`}>
          <LeafletMap mapRef={mapRef} online={onlineMap} onTileError={onTileError} onMapClick={onMapClick} />
          {mode === 'add' && <p className="map-hint" role="status">Bấm bản đồ để thêm điểm. <kbd>Esc</kbd> để thoát.</p>}
          {mode === 'locate' && <p className="map-hint" role="status">Bấm bản đồ để đánh dấu vị trí.</p>}
          {tileError && onlineMap && <p className="map-message" role="status">{tileErrorMessage}</p>}
          {!activePoints.length && mode === 'pan' && !tileError && <p className="map-message">Nhập CSV, GeoJSON hoặc thêm điểm trên bản đồ.</p>}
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
            <h3 className="result-heading">Kết quả phân tích</h3>
            <div className="spatial-metrics">
              <div><span>Ô Voronoi</span><strong>{result?.voronoiCells.length ?? '—'}</strong></div>
              <div><span>Tam giác</span><strong>{result?.delaunayTriangleCount ?? '—'}</strong></div>
              <div><span>Bao lồi</span><strong>{result ? fmtArea(result.hullAreaSquareMeters) : '—'}</strong></div>
            </div>
            {result?.warning && <p className="spatial-note analysis-warning">{result.warning}</p>}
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
            {groups.length === 1 ? <BinarySwitch label={'Chỉ nhóm ' + groups[0]}
              left="Tất cả" right={groups[0]} checked={group === groups[0]}
              onChange={checked => changeGroup(checked ? groups[0] : '')} /> : <>
              <label htmlFor="point-group">Lọc theo nhóm</label>
              <select id="point-group" value={group} onChange={event => changeGroup(event.target.value)}>
                <option value="">Tất cả các nhóm</option>
                {groups.map(category => <option key={category}>{category}</option>)}
              </select>
            </>}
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
        {!mapExpanded && <div className="inspector-footer">
          <button className="geo-button geo-primary" disabled={!activePoints.length || busy} onClick={() => analyze(area)}>Chạy phân tích</button>
          <p role="status">{status || 'Thêm điểm hoặc chọn một lớp để khảo sát kết quả.'}</p>
        </div>}
      </aside>
    </div>
    <footer className="spatial-footer">
      <span>{activePoints.length}/{points.length} điểm đang xét</span>
      <span>{result?.crsCode ?? 'WGS84'}</span>
      <span>{onlineMap ? 'Nền OpenStreetMap' : 'Nền lưới ngoại tuyến'}</span>
    </footer>
  </section>;
}
