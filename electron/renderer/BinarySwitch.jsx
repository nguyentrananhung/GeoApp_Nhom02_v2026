import React from 'react';

export default function BinarySwitch({ label, left, right, checked, onChange }) {
  return <button type="button" className="binary-switch" role="switch" aria-label={label}
    aria-checked={checked} title={left + ' / ' + right} onClick={() => onChange(!checked)}>
    <span className="binary-start">{left}</span>
    <span className="binary-track" aria-hidden="true" />
    <span className="binary-end">{right}</span>
  </button>;
}
