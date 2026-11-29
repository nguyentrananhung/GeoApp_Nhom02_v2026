import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Button, Checkbox } from '@fluentui/react-components';
import { LeafletMap, tileErrorMessage, tooltipText, useMapBackground } from './LeafletMap.jsx';
import { specialties, searchHospitals } from './hospitals.js';
import { useCurrentLocation } from './currentLocation.js';
import { useGeoPalette } from './theme.js';
import BinarySwitch from './BinarySwitch.jsx';
import hospitalsUrl from '../../data/hospitals/vietnam_hospitals.json?url';
import hanoiHospitalsUrl from '../../data/hospitals/hanoi_osm_hospitals.json?url';
import localRoadsUrl from '../../data/roads/hanoi_roads.json?url';

async function loadLocalData(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

const latLng = ([lon, lat]) => [lat, lon];
const normalizeSpecialty = value => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replaceAll('đ', 'd').trim();
const specialtyGroups = [...new Set(specialties.map(specialty => specialty.category))].map(category => ({
  category,
  items: specialties.filter(specialty => specialty.category === category),
}));

const fmtM = m => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${m.toFixed(0)} m`);
const fmtTime = s => {
  if (s == null) return '—';
  const min = Math.floor(s / 60);
  return min > 0 ? `${min} phút ${Math.round(s % 60)} giây` : `${Math.round(s)} giây`;
};

export default function HospitalFinder() {
  const palette = useGeoPalette();
  const mapRef = useRef(null);
  const searchRef = useRef(null);
  const revealedSummaryRef = useRef(null);
  const specialtyListRef = useRef(null);
  const { locating, locate, cancelLocation } = useCurrentLocation();
  const [hospitals, setHospitals] = useState([]);
  const [user, setUser] = useState([105.8342, 21.0278]);
  const [pickingOrigin, setPickingOrigin] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [selected, setSelected] = useState(['emergency_general']);
  const [specialtyQuery, setSpecialtyQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [requireEmergency, setRequireEmergency] = useState(true);
  const [includeUnverified, setIncludeUnverified] = useState(true);
  const [filterMode, setFilterMode] = useState('And');
  const [criterion, setCriterion] = useState('ShortestDistance');
  const [locationOnly, setLocationOnly] = useState(false);
  const [algorithm, setAlgorithm] = useState('A*');
  const [useOverpass, setUseOverpass] = useState(false);
  const { onlineMap, tileError, toggleBackground, onTileError } = useMapBackground();
  const [show, setShow] = useState({ hospitals: true, voronoi: true, roads: false, routes: true, altRoutes: true });
  const [summary, setSummary] = useState(null);
  const optimalHospital = summary?.optimalByRoad?.match.hospital;
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Chọn vị trí xuất phát và nhu cầu chuyên khoa, sau đó bấm Tìm bệnh viện tối ưu.');

  useEffect(() => {
    if (!pickingOrigin) return;
    function onEscape(event) {
      if (event.key === 'Escape') setPickingOrigin(false);
    }
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [pickingOrigin]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([loadLocalData(hospitalsUrl, controller.signal), loadLocalData(hanoiHospitalsUrl, controller.signal)])
      .then(([sample, hanoi]) => setHospitals([...sample, ...hanoi]))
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
    const reveal = summary && revealedSummaryRef.current !== summary && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    revealedSummaryRef.current = summary;
    L.circleMarker([user[1], user[0]], { radius: 8, color: palette.yellow, fillOpacity: 0.9 })
      .bindTooltip('Vị trí của bạn').addTo(layer);
    if (show.hospitals) {
      for (const h of hospitals) {
        if (h.id === optimalHospital?.id) continue;
        L.circleMarker([h.latitude, h.longitude], { radius: 5, color: palette.red, fillOpacity: 0.8 })
          .bindTooltip(tooltipText(h.verificationStatus === 'Unverified' ? h.name + ' · vị trí bản đồ, dịch vụ chưa xác minh' : h.name)).addTo(layer);
      }
    }
    if (summary) {
      if (show.voronoi) {
        for (const cell of summary.voronoiCells) {
          L.polygon(cell.polygon.map(([lon, lat]) => [lat, lon]), {
            color: cell.containsUser ? palette.peach : palette.teal, weight: 2, dashArray: '3 3',
            fillOpacity: cell.containsUser ? 0.19 : 0.09,
          }).bindTooltip(tooltipText(cell.hospitalName)).addTo(layer);
        }
      }
      if (show.roads) {
        for (const [[lon1, lat1], [lon2, lat2]] of summary.roadEdgesSample) {
          L.polyline([[lat1, lon1], [lat2, lon2]], { color: palette.subtext, weight: 1, opacity: 0.5 }).addTo(layer);
        }
      }
      const routeColors = [palette.blue, palette.mauve, palette.peach];
      summary.topHospitals.forEach((r, i) => {
        if (!(i === 0 ? show.routes : show.altRoutes)) return;
        const color = routeColors[i];
        if (r.route.length > 1) {
          const route = L.polyline(r.route.map(latLng), {
            color, weight: i === 0 ? 4 : 2, opacity: 0.9, smoothFactor: 0,
            dashArray: summary.usesFallbackGrid ? '8 6' : undefined,
          }).bindTooltip(tooltipText(summary.usesFallbackGrid ? 'Tuyến trên lưới mô phỏng' : r.match.hospital.name))
            .addTo(layer);
          if (r.isOptimalByRoad && reveal) {
            const path = route.getElement();
            if (summary.usesFallbackGrid) {
              path?.classList.add('simulated-route-reveal');
            } else {
              path?.setAttribute('pathLength', '1');
              path?.classList.add('optimal-route-reveal');
            }
          }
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
        icon: L.divIcon({ className: `optimal-hospital-pin${reveal ? ' optimal-hospital-appearing' : ''}`, iconSize: [24, 24] }),
        bubblingMouseEvents: false,
      }).bindTooltip(tooltipText(label), {
        className: 'optimal-hospital-tooltip', permanent: true, direction: 'top', offset: [0, -16],
      }).on('click', () => map.panTo(position, { animate: false })).addTo(layer);
      pin.getElement()?.setAttribute('aria-label', label);
    }
    return () => layer.remove();
  }, [user, hospitals, summary, show, optimalHospital, palette]);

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
    setPickingOrigin(false);
    setBusy(true);
    setStatus('Đang tìm bệnh viện tối ưu…');
    try {
      const result = await searchHospitals({
        userLon: user[0], userLat: user[1], hospitals,
        query: {
          requiredSpecialtyIds: locationOnly ? [] : selected,
          preferredSpecialtyIds: [],
          requiredServiceNames: !locationOnly && serviceFilter.trim() ? [serviceFilter.trim()] : [],
          requireEmergencyCapability: !locationOnly && requireEmergency,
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
    setPickingOrigin(false);
    setStatus('Đang lấy vị trí hiện tại…');
    void locate(({ longitude, latitude }) => {
      setUser([longitude, latitude]);
      mapRef.current?.setView([latitude, longitude], Math.max(mapRef.current.getZoom(), 14), { animate: false });
      invalidateSearch('Đã dùng vị trí hiện tại làm điểm xuất phát. Bấm tìm để cập nhật kết quả.');
    }, message => {
      setPickingOrigin(true);
      setStatus(`${message} Bấm trên bản đồ để chọn điểm xuất phát.`);
    });
  }

  function selectOrigin(lon, lat) {
    if (!pickingOrigin) return;
    if (lat < -80 || lat > 84) {
      setStatus('Chọn điểm xuất phát trong phạm vi vĩ độ −80 đến 84.');
      return;
    }
    const { lng } = L.latLng(lat, lon).wrap();
    cancelLocation();
    setPickingOrigin(false);
    setUser([lng, lat]);
    invalidateSearch(`Đã cập nhật vị trí xuất phát: ${lng.toFixed(5)}, ${lat.toFixed(5)}. Bấm tìm để cập nhật kết quả.`);
  }

  function toggleSpecialty(id) {
    changeFilter(setSelected, s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  }

  const specialtyTerm = normalizeSpecialty(specialtyQuery);
  const visibleSpecialtyGroups = specialtyTerm ? specialtyGroups.map(group => ({
    ...group,
    items: group.items.filter(specialty => normalizeSpecialty(specialty.name).includes(specialtyTerm)),
  })).filter(group => group.items.length) : specialtyGroups;

  const searchButton = <Button appearance="primary" disabled={busy || !hospitals.length || pickingOrigin} onClick={search}>
    {busy && <span className="search-spinner" aria-hidden="true" />}
    {busy ? 'Đang tìm…' : 'Tìm bệnh viện tối ưu'}
  </Button>;

  return <section id="hospital-page" aria-labelledby="hospital-title">
    <div className="intro">
      <h1 id="hospital-title">Bản đồ bệnh viện</h1>
      <p>Lọc bệnh viện mẫu theo chuyên khoa, xem vùng Voronoi và so sánh tuyến Dijkstra, A*.</p>
    </div>
    <div className="workspace map-layout" data-map-expanded={mapExpanded}>
      <article className="panel graph">
        <div className="heading">
          <div><h2>Bản đồ</h2><p>Vị trí: {user[0].toFixed(5)}, {user[1].toFixed(5)} · {hospitals.length} bệnh viện mẫu</p></div>
          <div className="actions">
            <Button aria-pressed={pickingOrigin} onClick={() => {
              cancelLocation();
              setPickingOrigin(value => !value);
            }}>Chọn điểm xuất phát</Button>
            <Button onClick={locateUser} disabled={locating}>{locating ? 'Đang định vị…' : 'Vị trí hiện tại'}</Button>
            <Button aria-pressed={onlineMap} onClick={toggleBackground}>
              Nền OpenStreetMap
            </Button>
            <Button className="map-size" aria-expanded={mapExpanded} onClick={() => setMapExpanded(value => !value)}>
              {mapExpanded ? 'Thu gọn bản đồ' : 'Mở rộng bản đồ'}
            </Button>
            {mapExpanded && searchButton}
          </div>
        </div>
        {mapExpanded && <p className="expanded-map-status" role="status">{status}</p>}
        <ul className="legend" aria-label="Lớp bản đồ">
          <li><Checkbox checked={show.hospitals} onChange={(_, d) => setShow(s => ({ ...s, hospitals: d.checked === true }))} label={optimalHospital ? 'Bệnh viện khác' : 'Bệnh viện'} /></li>
          <li><Checkbox checked={show.voronoi} onChange={(_, d) => setShow(s => ({ ...s, voronoi: d.checked === true }))} label="Ô Voronoi" /></li>
          <li><Checkbox checked={show.roads} onChange={(_, d) => setShow(s => ({ ...s, roads: d.checked === true }))} label="Mạng đường" /></li>
          <li><Checkbox checked={show.routes} onChange={(_, d) => setShow(s => ({ ...s, routes: d.checked === true }))} label="Tuyến tối ưu" /></li>
          <li><Checkbox checked={show.altRoutes} onChange={(_, d) => setShow(s => ({ ...s, altRoutes: d.checked === true }))} label="Tuyến thay thế" /></li>
        </ul>
        <div className={`spatial-map hospital-map${pickingOrigin ? ' mode-locate' : ''}`}>
          <LeafletMap mapRef={mapRef} center={[user[1], user[0]]} online={onlineMap} onTileError={onTileError} onMapClick={selectOrigin} />
          {pickingOrigin && <div className="origin-picker map-hint">
            <span role="status">Bấm bản đồ để đặt điểm xuất phát. <kbd>Esc</kbd> để hủy.</span>
            <button className="geo-button" onClick={() => {
              const center = mapRef.current?.getCenter();
              if (center) selectOrigin(center.lng, center.lat);
            }}>Dùng tâm bản đồ</button>
          </div>}
          {onlineMap && tileError && <p className="map-message" role="status">{tileErrorMessage}</p>}
        </div>
        {summary?.optimalByRoad && !summary.usesFallbackGrid &&
          <p className="route-note">Đoạn nét đứt nối vị trí xuất phát hoặc bệnh viện đến nút đường gần nhất.</p>}
        {summary?.topHospitals.length > 0 && <div className="hospital-results" role="region" aria-label="Kết quả tìm bệnh viện" tabIndex={0}>
          <table className="hospital-table">
            <thead><tr><th scope="col">#</th><th scope="col">Bệnh viện</th><th scope="col">Đường chim bay</th><th scope="col">Đường đi</th><th scope="col">Thời gian ước tính</th><th scope="col">Ghi chú</th></tr></thead>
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
          </table>
        </div>}
      </article>
      <aside className="panel controls" aria-labelledby="hospital-controls-title">
        <h2 id="hospital-controls-title">Nhu cầu y tế</h2>
        {!mapExpanded && <>
          <div className="hospital-search">{searchButton}</div>
          <p className="hospital-status" role="status">{status}</p>
        </>}
        <fieldset className="algorithm-switch">
          <legend>Thuật toán hiển thị tuyến</legend>
          <div className="algorithm-segments" data-algorithm={algorithm === 'A*' ? 'astar' : 'dijkstra'}>
            {['A*', 'Dijkstra'].map(name => <label key={name}>
              <input className="sr-only" type="radio" name="route-algorithm" checked={algorithm === name}
                onChange={() => changeFilter(setAlgorithm, name)} />
              <span>{name}</span>
            </label>)}
          </div>
        </fieldset>
        <div className="binary-field">
          <p>Phạm vi tìm kiếm</p>
          <BinarySwitch label="Tìm theo vị trí, bỏ lọc chuyên khoa" left="Theo chuyên khoa" right="Theo vị trí"
            checked={locationOnly} onChange={checked => changeFilter(setLocationOnly, checked)} />
        </div>
        {locationOnly && <p className="hospital-status">Tuyến dựa trên vị trí. Dịch vụ của các điểm bổ sung chưa được xác minh.</p>}
        {!locationOnly && <><fieldset className="specialty-list">
          <legend>Chuyên khoa bắt buộc</legend>
          <div className="specialty-tools">
            <input type="search" className="text-input" aria-label="Tìm chuyên khoa" placeholder="Tìm chuyên khoa…"
              value={specialtyQuery} onChange={event => {
                setSpecialtyQuery(event.target.value);
                specialtyListRef.current.scrollTop = 0;
              }} />
            <p>Đã chọn {selected.length}</p>
          </div>
          <div className="specialty-options" ref={specialtyListRef}>
            {visibleSpecialtyGroups.map(({ category, items }) => <div className="specialty-group" key={category}>
              <h3>{category}</h3>
              {items.map(specialty => <button className="specialty-option" type="button" key={specialty.id}
                aria-pressed={selected.includes(specialty.id)} onClick={() => toggleSpecialty(specialty.id)}>
                {specialty.name}
              </button>)}
            </div>)}
            {!visibleSpecialtyGroups.length && <p className="specialty-empty" role="status">Không tìm thấy chuyên khoa phù hợp.</p>}
          </div>
        </fieldset>
        <label htmlFor="svc">Dịch vụ (tùy chọn)</label>
        <input id="svc" className="text-input" value={serviceFilter} onChange={e => changeFilter(setServiceFilter, e.target.value)} placeholder="vd: Cấp cứu" />
        <Checkbox checked={requireEmergency} onChange={(_, d) => changeFilter(setRequireEmergency, d.checked === true)} label="Yêu cầu khoa cấp cứu xác minh" />
        <Checkbox checked={includeUnverified} onChange={(_, d) => changeFilter(setIncludeUnverified, d.checked === true)} label="Cho phép cấp cứu chưa xác minh (dự phòng)" />
        <div className="binary-field">
          <p>Chế độ lọc chuyên khoa</p>
          <BinarySwitch label="Có một trong số chuyên khoa" left="Tất cả" right="Một trong số" checked={filterMode === 'Or'}
            onChange={checked => changeFilter(setFilterMode, checked ? 'Or' : 'And')} />
        </div>
        </>}
        <div className="binary-field">
          <p>Tiêu chí đường đi</p>
          <BinarySwitch label="Ưu tiên tuyến nhanh nhất" left="Ngắn nhất" right="Nhanh nhất" checked={criterion === 'FastestRoute'}
            onChange={checked => changeFilter(setCriterion, checked ? 'FastestRoute' : 'ShortestDistance')} />
        </div>
        <Checkbox checked={useOverpass} onChange={(_, d) => changeFilter(setUseOverpass, d.checked === true)} label="Tải mạng đường OSM trực tuyến qua Overpass" />
        <p className="hospital-status">Vị trí bổ sung © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.</p>
      </aside>
    </div>
  </section>;
}
