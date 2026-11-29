import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Button, Checkbox, Select } from '@fluentui/react-components';
import { LeafletMap, tileErrorMessage, tooltipText, useMapBackground } from './LeafletMap.jsx';
import { specialties, searchHospitals } from './hospitals.js';
import { useCurrentLocation } from './currentLocation.js';
import { mocha } from './theme.js';
import hospitalsUrl from '../../data/hospitals/vietnam_hospitals.json?url';
import localRoadsUrl from '../../data/roads/hanoi_roads.json?url';

async function loadLocalData(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

const latLng = ([lon, lat]) => [lat, lon];
const routeColors = [mocha.blue, mocha.mauve, mocha.peach];

const fmtM = m => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${m.toFixed(0)} m`);
const fmtTime = s => {
  if (s == null) return '—';
  const min = Math.floor(s / 60);
  return min > 0 ? `${min} phút ${Math.round(s % 60)} giây` : `${Math.round(s)} giây`;
};

export default function HospitalFinder() {
  const mapRef = useRef(null);
  const searchRef = useRef(null);
  const { locating, locate, cancelLocation } = useCurrentLocation();
  const [hospitals, setHospitals] = useState([]);
  const [user, setUser] = useState([105.8342, 21.0278]);
  const [selected, setSelected] = useState(['emergency_general']);
  const [serviceFilter, setServiceFilter] = useState('');
  const [requireEmergency, setRequireEmergency] = useState(true);
  const [includeUnverified, setIncludeUnverified] = useState(true);
  const [filterMode, setFilterMode] = useState('And');
  const [criterion, setCriterion] = useState('ShortestDistance');
  const [algorithm, setAlgorithm] = useState('A*');
  const [useOverpass, setUseOverpass] = useState(false);
  const { onlineMap, tileError, toggleBackground, onTileError } = useMapBackground();
  const [show, setShow] = useState({ hospitals: true, voronoi: true, roads: false, routes: true, altRoutes: true });
  const [summary, setSummary] = useState(null);
  const optimalHospital = summary?.optimalByRoad?.match.hospital;
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Chọn vị trí xuất phát và nhu cầu chuyên khoa, sau đó bấm Tìm bệnh viện tối ưu.');

  useEffect(() => {
    const controller = new AbortController();
    loadLocalData(hospitalsUrl, controller.signal)
      .then(setHospitals)
      .catch(() => {
        if (!controller.signal.aborted) setStatus('Không tải được dữ liệu bệnh viện mẫu.');
      });
    return () => {
      controller.abort();
      searchRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;
    const layer = L.layerGroup().addTo(map);
    L.circleMarker([user[1], user[0]], { radius: 8, color: mocha.yellow, fillOpacity: 0.9 })
      .bindTooltip('Vị trí của bạn').addTo(layer);
    if (show.hospitals) {
      for (const h of hospitals) {
        if (h.id === optimalHospital?.id) continue;
        L.circleMarker([h.latitude, h.longitude], { radius: 5, color: mocha.red, fillOpacity: 0.8 })
          .bindTooltip(tooltipText(h.name)).addTo(layer);
      }
    }
    if (summary) {
      if (show.voronoi) {
        for (const cell of summary.voronoiCells) {
          L.polygon(cell.polygon.map(([lon, lat]) => [lat, lon]), {
            color: cell.containsUser ? mocha.peach : mocha.teal, weight: 2, dashArray: '3 3',
            fillOpacity: cell.containsUser ? 0.19 : 0.09,
          }).bindTooltip(tooltipText(cell.hospitalName)).addTo(layer);
        }
      }
      if (show.roads) {
        for (const [[lon1, lat1], [lon2, lat2]] of summary.roadEdgesSample) {
          L.polyline([[lat1, lon1], [lat2, lon2]], { color: mocha.subtext, weight: 1, opacity: 0.5 }).addTo(layer);
        }
      }
      summary.topHospitals.forEach((r, i) => {
        if (!(i === 0 ? show.routes : show.altRoutes)) return;
        const color = routeColors[i];
        if (r.route.length > 1) {
          L.polyline(r.route.map(latLng), {
            color, weight: i === 0 ? 4 : 2, opacity: 0.9, smoothFactor: 0,
            dashArray: summary.usesFallbackGrid ? '8 6' : undefined,
          }).bindTooltip(tooltipText(summary.usesFallbackGrid ? 'Tuyến trên lưới mô phỏng' : r.match.hospital.name))
            .addTo(layer);
        }
        for (const link of r.accessLinks) {
          L.polyline(link.map(latLng), { color, weight: 2, dashArray: '3 5' })
            .bindTooltip(tooltipText('Đoạn nối ước tính đến nút đường gần nhất')).addTo(layer);
        }
      });
    }
    if (optimalHospital) {
      const position = [optimalHospital.latitude, optimalHospital.longitude];
      const label = `Tối ưu · ${optimalHospital.name}`;
      const pin = L.marker(position, {
        icon: L.divIcon({ className: 'optimal-hospital-pin', iconSize: [24, 24] }),
        bubblingMouseEvents: false,
      }).bindTooltip(tooltipText(label), {
        className: 'optimal-hospital-tooltip', permanent: true, direction: 'top', offset: [0, -16],
      }).on('click', () => map.panTo(position, { animate: false })).addTo(layer);
      pin.getElement()?.setAttribute('aria-label', label);
    }
    return () => layer.remove();
  }, [user, hospitals, summary, show, optimalHospital]);

  function invalidateSearch(message = 'Tiêu chí đã thay đổi. Bấm tìm để cập nhật kết quả.') {
    searchRef.current?.abort();
    searchRef.current = null;
    setBusy(false);
    setSummary(null);
    setStatus(message);
  }

  function changeFilter(setValue, value) {
    invalidateSearch();
    setValue(value);
  }

  async function search() {
    if (!hospitals.length || searchRef.current) return;
    const controller = new AbortController();
    searchRef.current = controller;
    setSummary(null);
    setBusy(true);
    setStatus('Đang tìm bệnh viện tối ưu…');
    try {
      const result = await searchHospitals({
        userLon: user[0], userLat: user[1], hospitals,
        query: {
          requiredSpecialtyIds: selected,
          preferredSpecialtyIds: [],
          requiredServiceNames: serviceFilter.trim() ? [serviceFilter.trim()] : [],
          requireEmergencyCapability: requireEmergency,
          includeUnverifiedInEmergencyFallback: includeUnverified,
          filterMode,
        },
        criterion, preferredAlgorithm: algorithm, useOverpass, signal: controller.signal,
        loadLocalRoads: signal => loadLocalData(localRoadsUrl, signal),
      });
      if (controller.signal.aborted) return;
      setSummary(result);
      setStatus(result.eligibleCount === 0 ? result.notice : [
        `Đã xét tuyến cho ${result.roadCandidateCount}/${result.eligibleCount} bệnh viện phù hợp, chọn theo khoảng cách chim bay.`,
        `Nguồn đường: ${result.roadDataSource}.`,
        `${result.voronoiCells.length} ô Voronoi theo khoảng cách chim bay.`,
        !result.optimalByRoad && 'Không tìm thấy tuyến đến các bệnh viện đã xét.',
        result.notice,
      ].filter(Boolean).join(' '));
      const pts = result.topHospitals.flatMap(r => [...r.route, ...r.accessLinks.flat()]).map(latLng);
      if (pts.length) {
        mapRef.current?.fitBounds(L.latLngBounds(pts).pad(0.2), { animate: false, maxZoom: 16 });
      }
    } catch (error) {
      if (!controller.signal.aborted) setStatus(`Lỗi: ${error.message}`);
    } finally {
      if (searchRef.current === controller) {
        searchRef.current = null;
        setBusy(false);
      }
    }
  }

  function locateUser() {
    setStatus('Đang lấy vị trí hiện tại…');
    void locate(({ longitude, latitude }) => {
      setUser([longitude, latitude]);
      mapRef.current?.setView([latitude, longitude], Math.max(mapRef.current.getZoom(), 14), { animate: false });
      invalidateSearch('Đã dùng vị trí hiện tại làm điểm xuất phát. Bấm tìm để cập nhật kết quả.');
    }, message => setStatus(`${message} Bạn cũng có thể bấm trên bản đồ để chọn điểm xuất phát.`));
  }

  function toggleSpecialty(id) {
    changeFilter(setSelected, s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  }

  return <section id="hospital-page" aria-labelledby="hospital-title">
    <div className="intro">
      <h1 id="hospital-title">Bản đồ bệnh viện</h1>
      <p>Lọc bệnh viện mẫu theo chuyên khoa, xem vùng Voronoi và so sánh tuyến Dijkstra, A*.</p>
    </div>
    <div className="workspace">
      <article className="panel graph">
        <div className="heading">
          <div><h2>Bản đồ</h2><p>Vị trí: {user[0].toFixed(5)}, {user[1].toFixed(5)} · {hospitals.length} bệnh viện mẫu</p></div>
          <div className="actions">
            <Button onClick={locateUser} disabled={locating}>{locating ? 'Đang định vị…' : 'Vị trí hiện tại'}</Button>
            <Button aria-pressed={onlineMap} onClick={toggleBackground}>
              Nền OpenStreetMap
            </Button>
          </div>
        </div>
        <div className="spatial-map hospital-map">
          <LeafletMap mapRef={mapRef} center={[user[1], user[0]]} online={onlineMap} onTileError={onTileError} onMapClick={(lon, lat) => {
            cancelLocation();
            setUser([lon, lat]);
            invalidateSearch(`Đã cập nhật vị trí xuất phát: ${lon.toFixed(5)}, ${lat.toFixed(5)}. Bấm tìm để cập nhật kết quả.`);
          }} />
          {onlineMap && tileError && <p className="map-message" role="status">{tileErrorMessage}</p>}
        </div>
        <ul className="legend" aria-label="Chú giải">
          <li><Checkbox checked={show.hospitals} onChange={(_, d) => setShow(s => ({ ...s, hospitals: d.checked === true }))} label={optimalHospital ? 'Bệnh viện khác' : 'Bệnh viện'} /></li>
          <li><Checkbox checked={show.voronoi} onChange={(_, d) => setShow(s => ({ ...s, voronoi: d.checked === true }))} label="Ô Voronoi" /></li>
          <li><Checkbox checked={show.roads} onChange={(_, d) => setShow(s => ({ ...s, roads: d.checked === true }))} label="Mạng đường" /></li>
          <li><Checkbox checked={show.routes} onChange={(_, d) => setShow(s => ({ ...s, routes: d.checked === true }))} label="Tuyến tối ưu" /></li>
          <li><Checkbox checked={show.altRoutes} onChange={(_, d) => setShow(s => ({ ...s, altRoutes: d.checked === true }))} label="Tuyến thay thế" /></li>
        </ul>
        {summary?.optimalByRoad && !summary.usesFallbackGrid &&
          <p>Đoạn nét đứt nối vị trí xuất phát hoặc bệnh viện đến nút đường gần nhất.</p>}
        {summary?.topHospitals.length > 0 && <table className="hospital-table">
          <thead><tr><th>#</th><th>Bệnh viện</th><th>Đường chim bay</th><th>Đường đi</th><th>Thời gian ước tính</th><th>Ghi chú</th></tr></thead>
          <tbody>{summary.topHospitals.map(r => <tr key={r.match.hospital.id} className={r.isOptimalByRoad ? 'hospital-optimal-row' : undefined}>
            <td>{r.rank}</td>
            <th scope="row">{r.match.hospital.name}
              {r.isOptimalByRoad && <span className="hospital-optimal-label">Tối ưu theo đường</span>}
            </th>
            <td>{fmtM(r.straightLineMeters)}{r.isNearestStraightLine ? ' ⭐' : ''}</td>
            <td>{r.roadMeters == null ? '—' : fmtM(r.roadMeters)}</td>
            <td>{fmtTime(r.durationSeconds)}</td>
            <td>Dijkstra {r.dijkstraVisited ?? '—'} nút · A* {r.aStarVisited ?? '—'} nút</td>
          </tr>)}</tbody>
        </table>}
      </article>
      <aside className="panel controls" aria-labelledby="hospital-controls-title">
        <h2 id="hospital-controls-title">Nhu cầu y tế</h2>
        <fieldset className="specialty-list">
          <legend>Chuyên khoa bắt buộc</legend>
          {specialties.map(s => <Checkbox key={s.id} checked={selected.includes(s.id)}
            onChange={() => toggleSpecialty(s.id)} label={`${s.name} (${s.category})`} />)}
        </fieldset>
        <label htmlFor="svc">Dịch vụ (tùy chọn)</label>
        <input id="svc" className="text-input" value={serviceFilter} onChange={e => changeFilter(setServiceFilter, e.target.value)} placeholder="vd: Cấp cứu" />
        <Checkbox checked={requireEmergency} onChange={(_, d) => changeFilter(setRequireEmergency, d.checked === true)} label="Yêu cầu khoa cấp cứu xác minh" />
        <Checkbox checked={includeUnverified} onChange={(_, d) => changeFilter(setIncludeUnverified, d.checked === true)} label="Cho phép cấp cứu chưa xác minh (dự phòng)" />
        <label htmlFor="fmode">Chế độ lọc chuyên khoa</label>
        <Select id="fmode" value={filterMode} onChange={(_, d) => changeFilter(setFilterMode, d.value)}>
          <option value="And">Phải có tất cả (AND)</option>
          <option value="Or">Có một trong số (OR)</option>
        </Select>
        <label htmlFor="crit">Tiêu chí đường đi</label>
        <Select id="crit" value={criterion} onChange={(_, d) => changeFilter(setCriterion, d.value)}>
          <option value="ShortestDistance">Ngắn nhất (km)</option>
          <option value="FastestRoute">Nhanh nhất (thời gian)</option>
        </Select>
        <label htmlFor="algo">Thuật toán hiển thị tuyến</label>
        <Select id="algo" value={algorithm} onChange={(_, d) => changeFilter(setAlgorithm, d.value)}>
          <option value="A*">A*</option>
          <option value="Dijkstra">Dijkstra</option>
        </Select>
        <Checkbox checked={useOverpass} onChange={(_, d) => changeFilter(setUseOverpass, d.checked === true)} label="Tải mạng đường OSM trực tuyến qua Overpass" />
        <Button appearance="primary" disabled={busy || !hospitals.length} onClick={search}>
          {busy ? 'Đang tìm…' : 'Tìm bệnh viện tối ưu'}
        </Button>
        <p className="status" role="status">{status}</p>
      </aside>
    </div>
  </section>;
}
