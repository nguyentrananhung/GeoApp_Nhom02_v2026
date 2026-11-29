import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Checkbox, Select, Slider } from '@fluentui/react-components';
import { Delaunay } from 'd3-delaunay';
import { algorithms, generatePoints, plotBounds, presets } from './geometry.js';
import { Plot } from './Plot.jsx';
import { buildTrace } from './trace.js';

const demo = { id: 'demo', label: 'Ví dụ ngắn', count: 12 };
const inputs = [demo, ...presets];

export default function Walkthrough({ seed, onExport }) {
  const [presetId, setPresetId] = useState(demo.id);
  const [algorithm, setAlgorithm] = useState('0');
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [delay, setDelay] = useState(650);
  const [detailed, setDetailed] = useState(false);
  const [siteIndex, setSiteIndex] = useState(0);
  const [compare, setCompare] = useState(false);
  const canvasRef = useRef(null);
  const comparisonRef = useRef(null);
  const preset = inputs.find(item => item.id === presetId);
  const points = useMemo(() => generatePoints(preset, seed), [preset, seed]);
  const result = useMemo(() => ({ mesh: Delaunay.from(points) }), [points]);
  const canDetail = points.length <= 30 && (algorithm === '0' || algorithm === '1');
  const frames = useMemo(() => buildTrace(points, algorithm, {
    detailed: detailed && canDetail, siteIndex: algorithm === '3' ? siteIndex : 0,
  }), [points, algorithm, canDetail, detailed, siteIndex]);
  const end = frames.length - 1;
  const frame = frames[index];
  const comparison = useMemo(() => {
    if (!compare || algorithm !== '3') return null;
    const cell = result.mesh.voronoi(plotBounds).cellPolygon(siteIndex);
    return { title: 'Ô Voronoi đối ngẫu',
      paths: cell ? [{ points: cell, kind: 'main', close: true, fill: true }] : [],
      markers: [{ point: points[siteIndex], kind: 'active' }] };
  }, [algorithm, compare, points, result, siteIndex]);

  useEffect(() => {
    if (!playing || index >= end) return;
    const timeout = setTimeout(() => {
      setIndex(index + 1);
      if (index + 1 === end) setPlaying(false);
    }, delay);
    return () => clearTimeout(timeout);
  }, [delay, end, index, playing]);

  function seek(next) {
    setPlaying(false);
    setIndex(next);
  }

  function toggle() {
    if (!playing && index === end) setIndex(0);
    setPlaying(!playing);
  }

  return <div className="workspace walkthrough">
    <article className="panel graph" aria-labelledby="trace-plot-title">
      <div className="heading">
        <div><h2 id="trace-plot-title">{algorithms[Number(algorithm)]}</h2><p>{preset.count} điểm · Seed {seed}</p></div>
        <div className="actions">
          {algorithm === '3' && <Checkbox checked={compare} onChange={(_, data) => setCompare(data.checked === true)}
            label="So sánh với đối ngẫu" />}
          <Button onClick={() => onExport(canvasRef.current)}>Xuất PNG</Button>
        </div>
      </div>
      <div className={comparison ? 'trace-comparison' : undefined}>
        <div>
          {comparison && <h3>Ô đang cắt</h3>}
          <Plot points={points} result={result} trace={frame} canvasRef={canvasRef} />
        </div>
        {comparison && <div>
          <h3>Ô đối ngẫu hoàn chỉnh</h3>
          <Plot points={points} result={result} trace={comparison} canvasRef={comparisonRef} />
        </div>}
      </div>
      <div className="trace-description" aria-live={playing ? 'off' : 'polite'} aria-atomic="true">
        <div className="trace-step" key={index}>
          <h3>{frame.title}</h3>
          <p>{frame.description}</p>
        </div>
      </div>
    </article>
    <aside className="panel controls" aria-labelledby="trace-controls-title">
      <h2 id="trace-controls-title">Điều khiển từng bước</h2>
      <div className="trace-field">
        <label htmlFor="trace-algorithm">Thuật toán</label>
        <Select id="trace-algorithm" value={algorithm} onChange={(_, data) => {
          setAlgorithm(data.value);
          seek(0);
        }}>
          {algorithms.map((name, i) => <option key={name} value={String(i)}>{name}</option>)}
        </Select>
      </div>
      <div className="trace-field">
        <label htmlFor="trace-preset">Bộ dữ liệu</label>
        <Select id="trace-preset" value={presetId} onChange={(_, data) => {
          setPresetId(data.value);
          setSiteIndex(0);
          seek(0);
        }}>
          {inputs.map(item => <option key={item.id} value={item.id}>{item.label} · {item.count} điểm</option>)}
        </Select>
      </div>
      {algorithm === '3' && <div className="trace-field">
        <label htmlFor="trace-site">Điểm cần dựng ô</label>
        <Select id="trace-site" value={String(siteIndex)} onChange={(_, data) => {
          setSiteIndex(Number(data.value));
          seek(0);
        }}>
          {points.map(([x, y], i) => <option key={i} value={String(i)}>P{i + 1} ({x.toFixed(1)}, {y.toFixed(1)})</option>)}
        </Select>
      </div>}
      {canDetail && <Checkbox checked={detailed} onChange={(_, data) => {
        setDetailed(data.checked === true);
        seek(0);
      }} label="Hiện từng phép kiểm tra" />}
      {points.length > 50 && algorithm !== '3' && <p className="trace-note">Một số thao tác được gộp để dễ theo dõi tập điểm lớn.</p>}
      <div className="playback">
        <Button appearance="primary" onClick={toggle}>{playing ? 'Tạm dừng' : index === end ? 'Phát lại' : 'Phát'}</Button>
        <Button disabled={index === 0} onClick={() => seek(index - 1)}>Lùi</Button>
        <Button disabled={index === end} onClick={() => seek(index + 1)}>Tiếp</Button>
      </div>
      <div className="interval">
        <div className="interval-label"><label htmlFor="trace-timeline">Dòng thời gian</label>
          <Badge appearance="tint" color="brand">{index}/{end}</Badge></div>
        <Slider id="trace-timeline" min={0} max={end} value={index}
          aria-valuetext={`Bước ${index} trên ${end}`} onChange={(_, data) => seek(data.value)} />
      </div>
      <div className="interval">
        <div className="interval-label"><label htmlFor="trace-speed">Nghỉ giữa hai bước</label>
          <output htmlFor="trace-speed">{delay} ms</output></div>
        <Slider id="trace-speed" min={150} max={1650} step={100} value={delay}
          onChange={(_, data) => setDelay(data.value)} />
      </div>
      <Button disabled={index === 0 && !playing} onClick={() => seek(0)}>Về đầu</Button>
    </aside>
  </div>;
}
