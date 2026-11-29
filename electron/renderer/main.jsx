import React, { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Badge, Button, FluentProvider, ProgressBar, Select, Slider, Tab, TabList,
} from '@fluentui/react-components';
import { algorithms, generatePoints, presets, solve } from './geometry.js';
import { GeoPaletteContext, geoThemes, themePalettes } from './theme.js';
import BinarySwitch from './BinarySwitch.jsx';
import './style.css';

const Walkthrough = lazy(() => import('./Walkthrough.jsx'));
const Plot = lazy(() => import('./Plot.jsx').then(module => ({ default: module.Plot })));
const MapAnalysis = lazy(() => import('./MapAnalysis.jsx'));
const HospitalFinder = lazy(() => import('./HospitalFinder.jsx'));
const MosaicStudio = lazy(() => import('./MosaicStudio.jsx'));
const StationPlanner = lazy(() => import('./StationPlanner.jsx'));
const PackingStudio = lazy(() => import('./PackingStudio.jsx'));
const PageFlattenStudio = lazy(() => import('./PageFlattenStudio.jsx'));
const routes = new Set(['map', 'hospitals', 'simulation', 'mosaic', 'stations', 'packing', 'flatten']);

function readRoute() {
  const route = window.location.hash.slice(2);
  return routes.has(route) ? route : 'map';
}

function useHashRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const onChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

const formatPreset = preset => `${preset.label} · ${preset.count} điểm`;
const formatTime = new Intl.NumberFormat('vi', { maximumFractionDigits: 3 });
const seed = 20260409;

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Benchmark({ activePreset }) {
  const [records, setRecords] = useState([]);
  const [selected, setSelected] = useState(activePreset);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState('');
  const worker = useRef(null);
  useEffect(() => () => worker.current?.terminate(), []);

  function run() {
    setRunning(true);
    setNotice('Đang đo thời gian chạy…');
    const task = new Worker(new URL('./benchmark.worker.js', import.meta.url), { type: 'module' });
    worker.current = task;
    const finish = () => {
      task.terminate();
      worker.current = null;
      setRunning(false);
    };
    task.onmessage = ({ data }) => {
      setRecords(data);
      setSelected(activePreset);
      setNotice(`${data.reduce((sum, preset) => sum + preset.records.length, 0)} phép đo trên ${data.length} bộ dữ liệu.`);
      finish();
    };
    task.onerror = () => {
      setNotice('Không hoàn tất benchmark. Hãy chạy lại.');
      finish();
    };
    task.postMessage(seed);
  }

  function exportResults(asJson) {
    const rows = records.flatMap(preset => preset.records.map(record => ({
      preset: preset.id, points: preset.count, ...record,
    })));
    const text = asJson ? JSON.stringify(rows, null, 2)
      : ['preset,N,algorithm,elapsed_ms,elements', ...rows.map(row =>
          [row.preset, row.points, row.algorithm, row.ms.toFixed(6), row.elements].join(','))].join('\r\n');
    download(new Blob([text], { type: asJson ? 'application/json' : 'text/csv;charset=utf-8' }),
      `benchmark_summary.${asJson ? 'json' : 'csv'}`);
  }

  const comparison = records.find(preset => preset.id === selected);
  const max = Math.max(...(comparison?.records.map(record => record.ms) ?? []), Number.EPSILON);
  return <section id="benchmark" className="panel benchmark" aria-labelledby="benchmark-title">
    <div className="heading">
      <div><h2 id="benchmark-title">Benchmark thuật toán</h2><p>Đo từng thuật toán trên cả sáu bộ dữ liệu.</p></div>
      <div className="actions">
        <Button appearance="primary" disabled={running} onClick={run}>{running ? 'Đang đo…' : 'Chạy benchmark'}</Button>
        <Button disabled={!records.length || running} onClick={() => exportResults(false)}>Xuất CSV</Button>
        <Button disabled={!records.length || running} onClick={() => exportResults(true)}>Xuất JSON</Button>
      </div>
    </div>
    <p role="status">{notice}</p>
    {comparison && <div className="benchmark-data">
      <label htmlFor="benchmark-preset">Bộ dữ liệu so sánh</label>
      <Select id="benchmark-preset" value={selected} onChange={(_, data) => setSelected(data.value)}>
        {records.map(preset => <option key={preset.id} value={preset.id}>{formatPreset(preset)}</option>)}
      </Select>
      <table>
        <thead><tr><th scope="col">Thuật toán</th><th scope="col">Thời gian (ms)</th><th scope="col">Phần tử</th></tr></thead>
        <tbody>{comparison.records.map(row => <tr key={row.algorithm}>
          <th scope="row">{row.algorithm}</th>
          <td><div className="timing">
            <div aria-hidden="true"><i style={{ width: `${100 * row.ms / max}%` }} /></div>
            <span>{formatTime.format(row.ms)}</span>
          </div></td>
          <td>{row.elements}</td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}

const themeKey = 'geoapp.theme';

function readTheme() {
  try {
    return localStorage.getItem(themeKey) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function App() {
  const [appearance, setAppearance] = useState(readTheme);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = appearance;
    try {
      localStorage.setItem(themeKey, appearance);
    } catch {
      // The current window still switches themes when storage is unavailable.
    }
  }, [appearance]);
  const route = useHashRoute();
  const previousRoute = useRef(route);
  const mainRef = useRef(null);
  const [view, setView] = useState('trace');
  const [presetId, setPresetId] = useState(presets[0].id);
  const [stage, setStage] = useState(0);
  const [layer, setLayer] = useState('all');
  const [playing, setPlaying] = useState(false);
  const [interval, setIntervalMs] = useState(600);
  const [exportStatus, setExportStatus] = useState('');
  const canvasRef = useRef(null);
  const preset = presets.find(item => item.id === presetId);
  const overview = route === 'simulation' && view === 'overview';
  const points = useMemo(() => overview ? generatePoints(preset, seed) : null, [overview, preset]);
  const result = useMemo(() => points ? solve(points) : null, [points]);

  useEffect(() => {
    if (previousRoute.current === route) return;
    previousRoute.current = route;
    setPlaying(false);
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [route]);

  useEffect(() => {
    if (!playing || !overview) return;
    if (stage === 4) {
      setPlaying(false);
      return;
    }
    const timeout = setTimeout(() => setStage(stage + 1), interval);
    return () => clearTimeout(timeout);
  }, [playing, stage, interval, overview]);

  function reset() {
    setPlaying(false);
    setStage(0);
    setExportStatus('');
  }

  function play() {
    if (!playing && stage === 4) setStage(0);
    setPlaying(!playing);
  }

  function exportImage(canvas) {
    if (!canvas) return;
    canvas.toBlob(blob => {
      if (blob) {
        download(blob, 'geoapp.png');
        setExportStatus('Đã tạo ảnh PNG.');
      } else {
        setExportStatus('Không tạo được ảnh PNG.');
      }
    });
  }

  return <GeoPaletteContext.Provider value={themePalettes[appearance]}><FluentProvider theme={geoThemes[appearance]} className="app-frame">
    <header className="app-sidebar">
      <a className="skip-link" href="#main-content" onClick={event => {
        event.preventDefault();
        mainRef.current?.focus();
      }}>Đến nội dung chính</a>
      <div className="sidebar-inner">
        <a href="#/map" className="brand"><span aria-hidden="true">△</span>GeoApp</a>
        <nav aria-label="Điều hướng">
          <a href="#/map" aria-current={route === 'map' ? 'page' : undefined}>Không gian làm việc</a>
          <a href="#/hospitals" aria-current={route === 'hospitals' ? 'page' : undefined}>Bản đồ bệnh viện</a>
          <a href="#/simulation" aria-current={route === 'simulation' ? 'page' : undefined}>Phòng thuật toán</a>
          <a href="#/mosaic" aria-current={route === 'mosaic' ? 'page' : undefined}>Tranh Delaunay</a>
          <a href="#/stations" aria-current={route === 'stations' ? 'page' : undefined}>Tìm vị trí đặt trạm</a>
          <a href="#/packing" aria-current={route === 'packing' ? 'page' : undefined}>Khung đóng gói</a>
          <a href="#/flatten" aria-current={route === 'flatten' ? 'page' : undefined}>Làm phẳng trang sách</a>
        </nav>
        <div className="sidebar-settings">
          <BinarySwitch label="Giao diện tối" left="Sáng" right="Tối" checked={appearance === 'dark'}
            onChange={dark => setAppearance(dark ? 'dark' : 'light')} />
        </div>
      </div>
    </header>
    <main key={route} ref={mainRef} id="main-content" tabIndex={-1}
      className={route === 'simulation' ? 'shell route-content' : 'shell route-content map-shell'}>
      {route === 'map' && <Suspense fallback={<p role="status">Đang tải bản đồ…</p>}><MapAnalysis /></Suspense>}
      {route === 'hospitals' && <Suspense fallback={<p role="status">Đang tải…</p>}><HospitalFinder /></Suspense>}
      {route === 'mosaic' && <Suspense fallback={<p role="status">Đang tải trình dựng tranh…</p>}><MosaicStudio onDownload={download} /></Suspense>}
      {route === 'stations' && <Suspense fallback={<p role="status">Đang tải bản đồ…</p>}><StationPlanner /></Suspense>}
      {route === 'packing' && <Suspense fallback={<p role="status">Đang tải trình đo ảnh…</p>}><PackingStudio /></Suspense>}
      {route === 'flatten' && <Suspense fallback={<p role="status">Đang tải trình nắn ảnh…</p>}><PageFlattenStudio onDownload={download} /></Suspense>}
      {route === 'simulation' && <>
      <section id="simulation" aria-labelledby="main-title">
        <div className="intro">
          <h1 id="main-title">Phòng thí nghiệm hình học</h1>
          <p>Khám phá quan hệ giữa bao lồi, lưới Delaunay và các ô Voronoi.</p>
        </div>
        <div className="mode-switch" role="group" aria-label="Chế độ mô phỏng">
          <Button appearance={view === 'trace' ? 'primary' : 'secondary'} aria-pressed={view === 'trace'}
            onClick={() => { setPlaying(false); setView('trace'); }}>Từng bước thuật toán</Button>
          <Button appearance={view === 'overview' ? 'primary' : 'secondary'} aria-pressed={view === 'overview'}
            onClick={() => {
              if (view === 'overview') return;
              setStage(4);
              setView('overview');
            }}>Tổng quan kết quả</Button>
        </div>
        {view === 'trace' ? <Suspense fallback={<p role="status">Đang tải mô phỏng…</p>}>
          <Walkthrough seed={seed} onExport={exportImage} />
        </Suspense> : <div className="workspace">
          <article className="panel graph" aria-labelledby="graph-title">
            <div className="heading">
              <div><h2 id="graph-title">Mặt phẳng tọa độ</h2><p>{preset.count} điểm · Seed {seed}</p></div>
              <Button onClick={() => exportImage(canvasRef.current)}>Xuất PNG</Button>
            </div>
            <TabList className="layers" appearance="subtle" selectedValue={layer}
              onTabSelect={(_, data) => setLayer(data.value)} aria-label="Lớp hình học" size="small">
              <Tab value="all">Tất cả</Tab>
              <Tab value="points">Chỉ điểm</Tab>
              {algorithms.map((name, index) => <Tab key={name} value={String(index)}>{name}</Tab>)}
            </TabList>
            <Suspense fallback={<p role="status">Đang tải đồ thị…</p>}>
              <Plot points={points} result={result} stage={stage} layer={layer} canvasRef={canvasRef} />
            </Suspense>
          </article>
          <aside className="panel controls" aria-labelledby="controls-title">
            <h2 id="controls-title">Điều khiển mô phỏng</h2>
            <label htmlFor="preset">Bộ dữ liệu</label>
            <Select id="preset" value={presetId} onChange={(_, data) => {
              setPresetId(data.value);
              setPlaying(false);
              setStage(4);
              setExportStatus('');
            }}>
              {presets.map(item => <option key={item.id} value={item.id}>{formatPreset(item)}</option>)}
            </Select>
            <div className="playback">
              <Button appearance="primary" onClick={play}>{playing ? 'Tạm dừng' : 'Chạy mô phỏng'}</Button>
              <Button onClick={() => {
                setPlaying(false);
                setStage(stage === 4 ? 1 : stage + 1);
              }}>Từng bước</Button>
              <Button onClick={reset} disabled={!playing && stage === 0}>Đặt lại</Button>
            </div>
            <div className="interval">
              <div className="interval-label"><label htmlFor="interval">Nghỉ giữa hai bước</label><output htmlFor="interval">{interval} ms</output></div>
              <Slider id="interval" min={100} max={2000} step={100} value={interval}
                onChange={(_, data) => setIntervalMs(data.value)} />
            </div>
            <div className="stage-heading"><h3>Tiến trình</h3><Badge appearance="tint" color="brand">{stage}/4</Badge></div>
            <ProgressBar value={stage / 4} aria-label="Tiến trình mô phỏng" />
            <ol className="stages">
              {result.timings.map((item, index) => {
                const done = index < stage;
                const units = ['đỉnh', 'tam giác', 'ô', 'ô'];
                return <li key={item.algorithm} aria-current={index + 1 === stage ? 'step' : undefined}>
                  <span className={done ? 'complete' : ''}>{index + 1}</span>
                  <div><strong>{item.algorithm}</strong>
                    {done && <small>{index === 1 && item.elements === 0 ? 'Các điểm thẳng hàng' : `${item.elements} ${units[index]}`}</small>}
                  </div>
                </li>;
              })}
            </ol>
          </aside>
        </div>}
        <span className="sr-only" role="status">{exportStatus}</span>
      </section>
      <Benchmark activePreset={presetId} />
      </>}
    </main>
  </FluentProvider></GeoPaletteContext.Provider>;
}

createRoot(document.getElementById('root')).render(<App />);
