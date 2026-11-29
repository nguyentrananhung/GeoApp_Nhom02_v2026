import React, { useEffect, useMemo, useRef, useState } from 'react';
import ImageWipe from './ImageWipe.jsx';
import { readLocalImage } from './localImage.js';
import { movePageLandmark, pageMesh } from './pageFlatten.js';
import { createPageSample } from './pageSample.js';
import './pageFlatten.css';

function drawImage(canvas, { width, height, data }) {
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
}

function PageCompare({ original, flattened }) {
  const before = useRef(null);
  const after = useRef(null);
  useEffect(() => { drawImage(before.current, original); }, [original]);
  useEffect(() => { drawImage(after.current, flattened); }, [flattened]);

  return <ImageWipe width={original.width} height={original.height} beforeRef={before}
    afterRef={after} afterLabel="Trang đã làm phẳng" />;
}

function MeshEditor({ image, model, onCorrect, locked }) {
  const canvas = useRef(null);
  const [drag, setDrag] = useState(null);
  const { width, height } = image;
  const preview = drag ? movePageLandmark(model, drag.row, drag.column, drag.y, height) : model;
  const { source, triangles } = useMemo(() => pageMesh(width, height, preview), [width, height, preview]);

  useEffect(() => { drawImage(canvas.current, image); }, [image]);

  function move(event, finish) {
    if (!drag || event.pointerId !== drag.pointer) return;
    const screen = event.currentTarget.getScreenCTM();
    if (!screen) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(screen.inverse());
    if (finish) {
      setDrag(null);
      if (Math.abs(point.y - model.lines[drag.row].ys[drag.column]) > 0.5) {
        onCorrect(movePageLandmark(model, drag.row, drag.column, point.y, height));
      }
    } else setDrag({ ...drag, y: point.y });
  }

  let trianglePath = '';
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [source[triangles[i]], source[triangles[i + 1]], source[triangles[i + 2]]];
    trianglePath += 'M' + a.join(',') + 'L' + b.join(',') + 'L' + c.join(',') + 'Z';
  }

  return <div className="mosaic-art mosaic-wipe-art">
    <div className="mosaic-wipe" style={{ '--mosaic-ratio': width / height }}>
      <canvas ref={canvas} role="img" aria-label="Ảnh gốc có mốc dòng chữ" />
      <svg className="page-mesh" viewBox={[0, 0, width, height].join(' ')}
        onPointerMove={event => move(event, false)}
        onPointerUp={event => move(event, true)} onPointerCancel={() => setDrag(null)}>
        <path className="page-triangles" d={trianglePath} />
        {preview.lines.map(({ ys }, row) => <g key={row}>
          <polyline className="page-baseline" points={preview.xs.map((x, column) => x + ',' + ys[column]).join(' ')} />
          {preview.xs.map((x, column) => <circle key={column} className="page-landmark"
            cx={x} cy={ys[column]} r={3.3} onPointerDown={event => {
              if (locked || !event.isPrimary || event.button !== 0) return;
              const svg = event.currentTarget.ownerSVGElement;
              svg.setPointerCapture(event.pointerId);
              setDrag({ row, column, y: ys[column], pointer: event.pointerId });
            }} />)}
        </g>)}
      </svg>
    </div>
  </div>;
}

export default function PageFlattenStudio({ onDownload }) {
  const [source, setSource] = useState(createPageSample);
  const [correction, setCorrection] = useState(null);
  const [job, setJob] = useState(null);
  const [view, setView] = useState('compare');
  const [notice, setNotice] = useState('');
  const input = useRef(null);
  const fileRequest = useRef(0);

  useEffect(() => () => { fileRequest.current++; }, []);
  useEffect(() => {
    let worker;
    function fail() {
      setJob({ source, correction, message: 'Không khởi động được bộ xử lý ảnh.' });
    }
    try {
      worker = new Worker(new URL('./pageFlatten.worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        setJob({ ...data, source, correction });
        worker.terminate();
      };
      worker.onerror = fail;
      worker.postMessage({ image: source.image, model: correction });
    } catch {
      worker?.terminate();
      fail();
    }
    return () => worker?.terminate();
  }, [source, correction]);

  const current = job?.source === source ? job : null;
  const pending = !current || current.correction !== correction;
  const result = current?.result;
  const model = current?.model;

  function useSource(next) {
    setSource(next);
    setCorrection(null);
    setView('compare');
  }

  async function loadFile(file) {
    if (!file) return;
    const token = ++fileRequest.current;
    setNotice('Đang đọc ảnh…');
    try {
      const next = await readLocalImage(file, '#fff');
      if (token !== fileRequest.current) return;
      setNotice('');
      useSource(next);
    } catch (error) {
      if (token === fileRequest.current) setNotice(error.message);
    }
  }

  function exportPage() {
    const canvas = document.createElement('canvas');
    drawImage(canvas, result.image);
    canvas.toBlob(blob => {
      if (blob) {
        onDownload(blob, 'trang-sach-da-lam-phang.png');
        setNotice('Đã tạo ảnh PNG.');
      } else setNotice('Không tạo được ảnh PNG.');
    }, 'image/png');
  }

  const status = notice || (pending ? 'Đang dò dòng và nắn ảnh…' : current.message
    || (model.lines.length + ' dòng chữ · ' + result.triangles.length / 3 + ' tam giác'));

  return <section className="mosaic-studio page-flatten" aria-labelledby="page-flatten-title">
    <header className="mosaic-heading">
      <div className="intro">
        <h1 id="page-flatten-title">Làm phẳng trang sách</h1>
        <p>Dò dòng chữ và dùng lưới Delaunay để nắn ảnh trang giấy bị cong.</p>
      </div>
      <div className="actions">
        <input ref={input} type="file" accept="image/*" aria-label="Chọn ảnh trang sách" hidden onChange={event => {
          void loadFile(event.target.files[0]);
          event.target.value = '';
        }} />
        <button className="geo-button" onClick={() => {
          fileRequest.current++;
          setNotice('');
          useSource(createPageSample());
        }}>Dùng trang mẫu</button>
        <button className="geo-button mosaic-import" onClick={() => input.current?.click()}>Nhập ảnh</button>
      </div>
    </header>

    <div className="panel mosaic-controls">
      <div className="mosaic-layer-buttons" role="group" aria-label="Cách xem trang">
        <button className="geo-button" aria-pressed={view === 'compare'} onClick={() => setView('compare')}>So sánh kéo</button>
        <button className="geo-button" aria-pressed={view === 'mesh'} disabled={!result} onClick={() => setView('mesh')}>Lưới và mốc</button>
      </div>
      <div className="actions">
        {correction && <button className="geo-button" disabled={pending} onClick={() => {
          setNotice('');
          setCorrection(null);
        }}>Khôi phục mốc tự động</button>}
        <button className="geo-button" disabled={!result || pending} onClick={exportPage}>Xuất PNG</button>
      </div>
    </div>

    <div className="mosaic-workbench" onDragOver={event => {
      if (event.dataTransfer.types.includes('Files')) event.preventDefault();
    }} onDrop={event => {
      event.preventDefault();
      void loadFile(event.dataTransfer.files[0]);
    }}>
      {result ? <figure className="panel mosaic-preview">
        <figcaption className="mosaic-preview-heading">
          <div>
            <h2>{view === 'mesh' ? 'Mốc dò theo dòng chữ' : 'Ảnh gốc ↔ Trang đã làm phẳng'}</h2>
            <p>{view === 'mesh' ? 'Kéo một mốc lên hoặc xuống để sửa vị trí dò.' : 'Kéo vạch qua dòng chữ để xem thay đổi.'}</p>
          </div>
        </figcaption>
        {view === 'mesh'
          ? <MeshEditor image={source.image} model={model} locked={pending} onCorrect={next => {
            setNotice('');
            setCorrection(next);
          }} />
          : <PageCompare original={source.image} flattened={result.image} />}
      </figure> : <div className="panel mosaic-placeholder page-flatten-placeholder">
        <p>{pending ? 'Đang tìm dòng chữ…' : 'Hãy dùng ảnh rõ nét, chụp một trang và cắt sát mép.'}</p>
      </div>}
    </div>

    <div className="mosaic-footnote">
      <p className="mosaic-source"><strong>{source.name}</strong> · {source.image.width} × {source.image.height} px</p>
      <p role="status">{status}</p>
    </div>
  </section>;
}
