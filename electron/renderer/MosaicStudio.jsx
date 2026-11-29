import React, { useEffect, useRef, useState } from 'react';
import { mocha } from './theme.js';
import { createMosaicSample } from './mosaicSample.js';
import { readLocalImage } from './localImage.js';
import ImageWipe from './ImageWipe.jsx';
import { closeMosaicBitmaps, drawMosaicTriangles } from './mosaicPaint.js';
import './mosaic.css';

const views = [
  ['source', 'Ảnh gốc'],
  ['edges', 'Cạnh'],
  ['corners', 'Điểm góc'],
  ['mesh', 'Lưới'],
  ['mosaic', 'Tranh'],
  ['wipe', 'So sánh kéo'],
];
const formattedNumber = new Intl.NumberFormat('vi', { maximumFractionDigits: 2 });
const minPoints = 100;
const maxPoints = 10_000;

function paint(canvas, image, view, result, variant) {
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');

  if (view === 'mosaic' && variant.bitmap) {
    ctx.drawImage(variant.bitmap, 0, 0);
    return;
  }

  if (view === 'edges') {
    const pixels = ctx.createImageData(image.width, image.height);
    const edgeColor = [148, 226, 213];
    const background = [17, 17, 27];
    for (let i = 0; i < result.edges.length; i++) {
      const rgb = result.edges[i] ? edgeColor : background;
      const offset = i * 4;
      pixels.data[offset] = rgb[0];
      pixels.data[offset + 1] = rgb[1];
      pixels.data[offset + 2] = rgb[2];
      pixels.data[offset + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    return;
  }

  ctx.putImageData(image, 0, 0);
  if (view === 'source') return;
  if (view === 'corners') {
    const radius = Math.max(2, Math.max(image.width, image.height) * 0.006);
    ctx.fillStyle = mocha.yellow;
    ctx.strokeStyle = mocha.crust;
    ctx.lineWidth = 1.5;
    for (const point of result.corners) {
      ctx.beginPath();
      ctx.arc(...point, radius, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
    return;
  }

  drawMosaicTriangles(ctx, variant, view === 'mesh' ? mocha.teal : undefined);
}

function MosaicPreview({ title, image, view, result, variant, onExport }) {
  const canvas = useRef(null);
  const features = view === 'edges' || view === 'corners' ? result : null;
  useEffect(() => {
    paint(canvas.current, image, view, features, variant);
  }, [image, view, features, variant]);

  return <figure className="panel mosaic-preview">
    <figcaption className="mosaic-preview-heading">
      <div>
        <h2>{title}</h2>
        {variant && <p>{variant.points.length} điểm · {variant.triangles.length / 3} tam giác · RMSE {formattedNumber.format(variant.rmse)}</p>}
      </div>
      {view === 'mosaic' && <button className="geo-button" aria-label={'Xuất PNG ' + title}
        onClick={() => onExport(canvas.current)}>Xuất PNG</button>}
    </figcaption>
    <div className="mosaic-art"><canvas ref={canvas} role="img" aria-label={title} /></div>
  </figure>;
}

function MosaicWipe({ image, result }) {
  const sourceCanvas = useRef(null);
  const mosaicCanvas = useRef(null);
  const variant = result.adaptive;

  useEffect(() => {
    paint(sourceCanvas.current, image, 'source');
  }, [image]);

  useEffect(() => {
    paint(mosaicCanvas.current, image, 'mosaic', null, variant);
  }, [image, variant]);

  return <figure className="panel mosaic-preview">
    <figcaption className="mosaic-preview-heading">
      <div>
        <h2>Ảnh gốc ↔ Tranh theo chi tiết</h2>
        <p>Kéo vạch để so sánh cùng một vị trí trên ảnh.</p>
      </div>
      <p>{variant.points.length} điểm</p>
    </figcaption>
    <ImageWipe width={image.width} height={image.height} beforeRef={sourceCanvas}
      afterRef={mosaicCanvas} afterLabel="Tranh theo chi tiết" />
  </figure>;
}

function MosaicBudget({ budget, onChange }) {
  const [draft, setDraft] = useState(null);

  function commit(value) {
    setDraft(null);
    const points = Number(value);
    if (value !== '' && Number.isInteger(points)) {
      onChange(Math.min(maxPoints, Math.max(minPoints, points)), false);
    }
  }

  return <div className="mosaic-budget">
    <label htmlFor="mosaic-points">Số điểm</label>
    <input id="mosaic-points" type="range" min={minPoints} max={maxPoints} value={budget}
      onChange={event => {
        setDraft(null);
        onChange(Number(event.target.value), true);
      }} />
    <input className="mosaic-budget-number" type="number" min={minPoints} max={maxPoints} inputMode="numeric"
      aria-label="Nhập số điểm" value={draft ?? budget} onChange={event => setDraft(event.target.value)}
      onBlur={event => { if (draft !== null) commit(event.target.value); }}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === 'Escape') setDraft(null);
      }} />
  </div>;
}

export default function MosaicStudio({ onDownload }) {
  const [source, setSource] = useState(createMosaicSample);
  const [{ budget, defer }, setBudget] = useState({ budget: 300, defer: false });
  const [view, setView] = useState('mosaic');
  const [job, setJob] = useState(null);
  const [reading, setReading] = useState(false);
  const [notice, setNotice] = useState('');
  const input = useRef(null);
  const fileRequest = useRef(0);
  const workerRef = useRef(null);

  useEffect(() => () => { fileRequest.current++; }, []);
  useEffect(() => () => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, [source]);
  useEffect(() => {
    let worker;
    function fail() {
      worker?.terminate();
      if (workerRef.current === worker) workerRef.current = null;
      setJob({ source, budget, message: 'Không khởi động được bộ xử lý ảnh. Hãy thử lại với ảnh mẫu.' });
    }

    function requestRender() {
      try {
        const firstRequest = !workerRef.current;
        worker = workerRef.current ?? new Worker(new URL('./mosaic.worker.js', import.meta.url), { type: 'module' });
        workerRef.current = worker;
        worker.onmessage = ({ data }) => {
          if (data.budget === budget) setJob({ ...data, source });
          else closeMosaicBitmaps(data.result);
        };
        worker.onerror = fail;
        worker.postMessage(firstRequest ? { image: source.image, budget } : { budget });
      } catch {
        fail();
      }
    }

    const timer = defer ? setTimeout(requestRender, 45) : undefined;
    if (!defer) requestRender();
    return () => {
      clearTimeout(timer);
      if (worker) worker.onmessage = ({ data }) => closeMosaicBitmaps(data.result);
    };
  }, [source, budget, defer]);

  const jobResult = job?.result;
  useEffect(() => () => closeMosaicBitmaps(jobResult), [jobResult]);

  const current = job?.source === source;
  const result = current ? job.result : null;
  const pending = !current || job.budget !== budget;
  const status = notice || (reading ? 'Đang đọc ảnh…' : pending ? 'Đang phát hiện đặc trưng và dựng tam giác…'
    : job.message || 'Đã dựng hai bản tranh trong ' + formattedNumber.format(result.elapsedMs) + ' ms.');
  const comparison = view === 'mosaic' || view === 'mesh';
  const canShow = view === 'source' || result;

  async function loadFile(file) {
    if (!file) return;
    const request = ++fileRequest.current;
    setReading(true);
    setNotice('');
    try {
      const next = await readLocalImage(file, '#fff');
      if (request !== fileRequest.current) return;
      setSource(next);
      setView(currentView => currentView === 'wipe' ? currentView : 'mosaic');
    } catch (error) {
      if (request === fileRequest.current) {
        setNotice(error.message);
      }
    } finally {
      if (request === fileRequest.current) setReading(false);
    }
  }

  function loadSample() {
    fileRequest.current++;
    setReading(false);
    setNotice('');
    setSource(createMosaicSample());
    setView(currentView => currentView === 'wipe' ? currentView : 'mosaic');
  }

  function exportPng(canvas, name) {
    canvas.toBlob(blob => {
      if (!blob) {
        setNotice('Không thể xuất PNG.');
        return;
      }
      onDownload(blob, name);
      setNotice('Đã tạo ảnh PNG.');
    }, 'image/png');
  }

  return <section className="mosaic-studio" aria-labelledby="mosaic-title">
    <div className="mosaic-heading">
      <div className="intro">
        <h1 id="mosaic-title">Tranh Delaunay</h1>
        <p>Nhập ảnh hoặc thả vào khung so sánh để xem hai cách lấy mẫu với cùng số điểm.</p>
      </div>
      <div className="actions">
        <input ref={input} type="file" accept="image/*" aria-label="Chọn tệp ảnh" hidden onChange={event => {
          void loadFile(event.target.files[0]);
          event.target.value = '';
        }} />
        <button className="geo-button" onClick={loadSample}>Dùng ảnh mẫu</button>
        <button className="geo-button mosaic-import" onClick={() => input.current?.click()}>Nhập ảnh</button>
      </div>
    </div>

    <div className="panel mosaic-controls">
      <div className="mosaic-layer-buttons" role="group" aria-label="Lớp ảnh">
        {views.map(([id, label]) => <button className="geo-button" key={id} aria-pressed={view === id}
          disabled={id !== 'source' && !result && !pending} onClick={() => setView(id)}>{label}</button>)}
      </div>
      <MosaicBudget budget={budget} onChange={(points, defer) => {
        setBudget(previous => previous.budget === points && previous.defer === defer ? previous : { budget: points, defer });
        setNotice('');
      }} />
    </div>

    <div className={`mosaic-workbench${comparison ? ' mosaic-compare' : ''}`}
      onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }}
      onDrop={event => {
        event.preventDefault();
        void loadFile(event.dataTransfer.files[0]);
      }}>
      {view === 'wipe' && result ? <MosaicWipe image={source.image} result={result} /> : canShow && comparison ? <>
        <MosaicPreview title="Rải đều" image={source.image} view={view} result={result} variant={result.uniform}
          onExport={canvas => exportPng(canvas, 'delaunay-rai-deu.png')} />
        <MosaicPreview title="Theo chi tiết" image={source.image} view={view} result={result} variant={result.adaptive}
          onExport={canvas => exportPng(canvas, 'delaunay-theo-chi-tiet.png')} />
      </> : canShow ? <MosaicPreview title={views.find(([id]) => id === view)[1]} image={source.image} view={view} result={result} />
        : <div className="panel mosaic-placeholder"><p>{pending ? 'Đang dựng ảnh xem trước…' : 'Hãy chọn ảnh khác hoặc quay về ảnh mẫu.'}</p></div>}
    </div>

    <div className="mosaic-footnote">
      <p className="mosaic-source"><strong title={source.name}>{source.name}</strong> · {source.image.width} × {source.image.height} px</p>
      {result && <p>{result.corners.length} mốc góc · {result.edgePointCount} mốc cạnh · RMSE RGB càng thấp càng gần ảnh gốc.</p>}
      <p role="status">{status}</p>
    </div>
  </section>;
}
