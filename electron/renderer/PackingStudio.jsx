import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fitPackingBox, segmentObject } from './packing.js';
import { readLocalImage } from './localImage.js';
import './applicationDemos.css';

const number = new Intl.NumberFormat('vi', { maximumFractionDigits: 1 });
const layers = [['image', 'Ảnh gốc'], ['mask', 'Tách nền'], ['hull', 'Bao lồi'], ['box', 'Khung xoay']];

function createSample() {
  const canvas = document.createElement('canvas');
  canvas.width = 680;
  canvas.height = 440;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ebe8e2';
  ctx.fillRect(0, 0, 680, 440);
  ctx.translate(340, 220);
  ctx.rotate(-Math.PI / 6);
  const silhouette = new Path2D('M-230,-42 L-158,-68 L-119,-40 L117,-40 L155,-62 L220,-54 L233,-19 L187,-17 L167,0 L187,17 L233,19 L220,54 L155,62 L117,40 L-119,40 L-158,68 L-230,42Z');
  const gradient = ctx.createLinearGradient(0, -68, 0, 68);
  gradient.addColorStop(0, '#da792e');
  gradient.addColorStop(0.35, '#ba5522');
  gradient.addColorStop(1, '#814025');
  ctx.fillStyle = gradient;
  ctx.fill(silhouette);
  ctx.strokeStyle = '#723923';
  ctx.lineWidth = 3;
  ctx.stroke(silhouette);
  ctx.fillStyle = '#663a2a';
  ctx.beginPath();
  ctx.roundRect(-114, -17, 232, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#eca768';
  ctx.font = '600 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CỜ LÊ MẪU', 0, 5);
  ctx.fillStyle = '#ebe8e2';
  ctx.beginPath();
  ctx.arc(-180, 0, 24, 0, 2 * Math.PI);
  ctx.fill();
  return { name: 'Cờ lê đặt chéo', image: ctx.getImageData(0, 0, 680, 440) };
}

function imageUrl(image, mask) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  if (mask) {
    const silhouette = ctx.createImageData(image.width, image.height);
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      const offset = i * 4;
      silhouette.data[offset] = 148;
      silhouette.data[offset + 1] = 226;
      silhouette.data[offset + 2] = 213;
      silhouette.data[offset + 3] = 255;
    }
    ctx.putImageData(silhouette, 0, 0);
  } else ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

const pointList = points => points.map(point => point.join(',')).join(' ');

export default function PackingStudio() {
  const [source, setSource] = useState(createSample);
  const [threshold, setThreshold] = useState(35);
  const [view, setView] = useState('box');
  const [step, setStep] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [calibrating, setCalibrating] = useState(false);
  const [reference, setReference] = useState([]);
  const [referenceCm, setReferenceCm] = useState('');
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const input = useRef(null);
  const request = useRef(0);

  const segmented = useMemo(() => segmentObject(source.image, threshold), [source, threshold]);
  const packing = useMemo(() => segmented && fitPackingBox(segmented.points), [segmented]);
  const photo = useMemo(() => imageUrl(source.image), [source]);
  const mask = useMemo(() => view === 'mask' && segmented && imageUrl(source.image, segmented.mask), [source, segmented, view]);
  const referenceLength = reference.length === 2
    ? Math.hypot(reference[0][0] - reference[1][0], reference[0][1] - reference[1][1]) : 0;
  const cm = Number(referenceCm);
  const scale = referenceLength > 0 && Number.isFinite(cm) && cm > 0 ? cm / referenceLength : null;
  const unit = scale ? 'cm' : 'px';
  const factor = scale ?? 1;
  const frame = packing && (step == null ? packing.best : packing.frames[step] ?? packing.best);
  const saving = packing ? (1 - packing.best.area / packing.aligned.area) * 100 : 0;
  const length = value => number.format(value * factor);
  const area = value => number.format(value * factor ** 2) + ' ' + unit + '²';

  useEffect(() => () => { request.current++; }, []);
  useEffect(() => {
    if (!playing || !packing) return;
    const timer = setTimeout(() => {
      if (step + 1 < packing.frames.length) setStep(step + 1);
      else {
        setStep(null);
        setPlaying(false);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [playing, packing, step]);

  function chooseView(next) {
    setView(next);
    setPlaying(false);
    setStep(null);
    setCalibrating(false);
  }

  function replaceSource(next) {
    setSource(next);
    setReference([]);
    setReferenceCm('');
    chooseView('box');
  }

  async function loadFile(file) {
    if (!file) return;
    const token = ++request.current;
    setReading(true);
    setError('');
    try {
      const next = await readLocalImage(file);
      if (token === request.current) replaceSource(next);
    } catch (problem) {
      if (token === request.current) setError(problem.message);
    } finally {
      if (token === request.current) setReading(false);
    }
  }

  function markReference(event) {
    if (!calibrating) return;
    const svg = event.currentTarget;
    const screen = svg.getScreenCTM();
    if (!screen) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(screen.inverse());
    if (x < 0 || y < 0 || x > source.image.width || y > source.image.height) return;
    if (reference.length === 1) {
      if (Math.hypot(x - reference[0][0], y - reference[0][1]) < 1) return;
      setReference([...reference, [x, y]]);
      setCalibrating(false);
    } else setReference([[x, y]]);
  }

  const { width, height } = source.image;
  const boundsPoints = packing && view === 'box'
    ? packing.frames.flatMap(result => result.corners) : [];
  const left = Math.min(0, ...boundsPoints.map(([x]) => x));
  const top = Math.min(0, ...boundsPoints.map(([, y]) => y));
  const right = Math.max(width, ...boundsPoints.map(([x]) => x));
  const bottom = Math.max(height, ...boundsPoints.map(([, y]) => y));
  const angle = frame ? ((Math.atan2(Math.sin(frame.angle), Math.cos(frame.angle)) * 180 / Math.PI + 180) % 180) : 0;

  return <section className="demo-page" aria-labelledby="packing-title">
    <div className="demo-heading">
      <div className="intro">
        <h1 id="packing-title">Khung đóng gói</h1>
        <p>Dùng bao lồi để tìm hình chữ nhật có diện tích nhỏ nhất quanh vật trong ảnh.</p>
      </div>
      <div className="actions">
        <input ref={input} type="file" accept="image/*" aria-label="Ảnh vật cần đo" hidden onChange={event => {
          void loadFile(event.target.files[0]);
          event.target.value = '';
        }} />
        <button className="geo-button" onClick={() => {
          request.current++;
          setError('');
          setReading(false);
          setThreshold(35);
          replaceSource(createSample());
        }}>Dùng ảnh mẫu</button>
        <button className="geo-button demo-primary" onClick={() => input.current?.click()}>Nhập ảnh</button>
      </div>
    </div>

    <div className="panel demo-layer-bar" role="group" aria-label="Lớp ảnh">
      {layers.map(([id, label]) => <button key={id} className="geo-button" aria-pressed={view === id}
        onClick={() => chooseView(id)}>{label}</button>)}
    </div>

    <div className="demo-workbench">
      <div className="panel demo-viewport" onDragOver={event => {
        if (event.dataTransfer.types.includes('Files')) event.preventDefault();
      }} onDrop={event => {
        event.preventDefault();
        void loadFile(event.dataTransfer.files[0]);
      }}>
        <div className={'packing-stage' + (calibrating ? ' packing-calibrating' : '')}>
          <svg viewBox={[left - 8, top - 8, right - left + 16, bottom - top + 16].join(' ')}
            role="img" aria-label={layers.find(([id]) => id === view)[1]} onClick={markReference}>
            <rect width={width} height={height} className="packing-image-bg" />
            {view === 'mask' ? mask && <image href={mask} width={width} height={height} />
              : <image href={photo} width={width} height={height} />}
            {packing && (view === 'hull' || view === 'box') && <polygon points={pointList(packing.hull)} className="packing-hull"
              fill={view === 'hull' ? 'rgba(148, 226, 213, .18)' : 'none'} />}
            {frame && view === 'box' && <>
              <polygon points={pointList(packing.aligned.corners)} className="packing-aligned" />
              <polygon points={pointList(frame.corners)} className="packing-box" />
            </>}
            {reference.length === 2 && <polyline className="packing-reference" points={pointList(reference)} />}
            {reference.map(([x, y], index) => <circle key={index} cx={x} cy={y} r="3.5" className="packing-anchor" />)}
          </svg>
        </div>
        <div className="demo-map-bar">
          <span className="demo-caption packing-filename" title={source.name}>{source.name} · {width} × {height} px</span>
          {view === 'box' && <div className="demo-legend"><span className="packing-axis-key">Khung ngang</span><span className="packing-box-key">Khung xoay</span></div>}
        </div>
      </div>

      <aside className="panel demo-inspector" aria-label="Kết quả khung xoay">
        <h2>Kích thước khung tối ưu</h2>
        <dl className="demo-metrics">
          <div><dt>Dài × rộng</dt><dd>{packing ? length(Math.max(packing.best.width, packing.best.height))
            + ' × ' + length(Math.min(packing.best.width, packing.best.height)) + ' ' + unit : '—'}</dd></div>
          <div><dt>Diện tích</dt><dd>{packing ? area(packing.best.area) : '—'}</dd></div>
        </dl>
        {packing && <p className="demo-gain">Giảm {number.format(saving)}% so với khung ngang</p>}
        <div className="demo-inspector-actions">
          <button className="geo-button demo-primary" disabled={!packing} onClick={() => {
            if (playing) {
              setPlaying(false);
              return;
            }
            setView('box');
            setCalibrating(false);
            setStep(step ?? 0);
            setPlaying(true);
          }}>{playing ? 'Tạm dừng' : step == null ? 'Chạy các góc xoay' : 'Tiếp tục xoay'}</button>
          {step != null && <button className="geo-button" onClick={() => {
            setPlaying(false);
            setStep(null);
          }}>Về góc tối ưu</button>}
        </div>
        {step != null && frame && <label className="packing-step">
          <span>Góc {step + 1}/{packing.frames.length} · {number.format(angle)}° · {area(frame.area)}</span>
          <input type="range" min="0" max={packing.frames.length - 1} value={step} onChange={event => {
            setPlaying(false);
            setStep(Number(event.target.value));
          }} />
        </label>}
        <div className="packing-controls">
          <label className="packing-step"><span>Ngưỡng tách nền <output>{threshold}</output></span>
            <input aria-label="Ngưỡng tách nền" type="range" min="5" max="130" value={threshold} disabled={segmented?.alphaMask} onChange={event => {
              setThreshold(Number(event.target.value));
              setStep(null);
              setPlaying(false);
            }} />
          </label>
          <p className="demo-caption">{segmented?.alphaMask ? 'Dùng độ trong suốt để tách vật.'
            : 'Dùng ảnh chụp từ trên xuống với một vật, nền màu trơn và tương phản.'}</p>
          <button className="geo-button" aria-pressed={calibrating} onClick={() => {
            if (calibrating) {
              setCalibrating(false);
              if (reference.length === 1) setReference([]);
              return;
            }
            chooseView('image');
            setReference([]);
            setCalibrating(true);
          }}>{calibrating ? 'Hủy chọn đoạn chuẩn' : 'Chọn đoạn chuẩn trên ảnh'}</button>
          {reference.length === 2 && <label className="packing-step">
            <span>Độ dài đoạn chuẩn (cm)</span>
            <input type="number" min="0.01" step="any" inputMode="decimal" value={referenceCm}
              onChange={event => setReferenceCm(event.target.value)} />
          </label>}
        </div>
        <p className="demo-caption" role="status">{error || (reading ? 'Đang đọc ảnh…'
          : calibrating ? (reference.length ? 'Bấm điểm thứ hai trên ảnh.' : 'Bấm điểm đầu tiên trên ảnh.')
            : !packing ? 'Chưa tách được vật. Thử giảm ngưỡng hoặc dùng ảnh khác.' : packing.hull.length + ' đỉnh bao lồi.')}</p>
      </aside>
    </div>
  </section>;
}
