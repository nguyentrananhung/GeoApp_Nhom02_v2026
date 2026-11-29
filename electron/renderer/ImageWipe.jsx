import React, { useState } from 'react';
import './mosaic.css';

export default function ImageWipe({ width, height, beforeRef, afterRef, afterLabel }) {
  const [split, setSplit] = useState(50);
  return <div className="mosaic-art mosaic-wipe-art">
    <div className="mosaic-wipe" style={{ '--mosaic-ratio': width / height, '--mosaic-split': split + '%' }}>
      <canvas ref={afterRef} role="img" aria-label={afterLabel} />
      <canvas ref={beforeRef} className="mosaic-wipe-source" role="img" aria-label="Ảnh gốc" />
      <div className="mosaic-wipe-line" aria-hidden="true" />
      <div className="mosaic-wipe-handle" aria-hidden="true">‹ ›</div>
      <input type="range" className="mosaic-wipe-range" min="0" max="100" value={split}
        aria-label="Vị trí vạch so sánh" aria-valuetext={split + '% ảnh gốc, ' + (100 - split) + '% ' + afterLabel.toLowerCase()}
        onChange={event => setSplit(Number(event.target.value))} />
    </div>
  </div>;
}
