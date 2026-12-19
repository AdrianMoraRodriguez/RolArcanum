// Reordenar listas arrastrando un asa ⠿ (ratón o dedo) o con ↑ ↓ desde el
// teclado. Lo usan las tablas de las fichas y el editor del inicio.

import { useRef, useState } from 'react';

export const moveItem = (list, from, to) => {
  const out = list.slice();
  const [it] = out.splice(from, 1);
  out.splice(to, 0, it);
  return out;
};

export function useRowDrag(onMove) {
  const refs = useRef([]);
  const [drag, setDrag] = useState(null);   // { from, to }
  const targetFor = y => {
    const els = refs.current.filter(Boolean);
    let to = els.length - 1;
    for (let i = 0; i < els.length; i++) {
      const r = els[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) { to = i; break; }
    }
    return to;
  };
  const handleProps = i => ({
    onPointerDown: e => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setDrag({ from: i, to: i });
    },
    onPointerMove: e => {
      if (!drag) return;
      const to = targetFor(e.clientY);
      if (to !== drag.to) setDrag({ ...drag, to });
    },
    onPointerUp: () => {
      if (drag && drag.to !== drag.from) onMove(drag.from, drag.to);
      setDrag(null);
    },
    onPointerCancel: () => setDrag(null),
    onKeyDown: e => {
      if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); onMove(i, i - 1); }
      if (e.key === 'ArrowDown') { e.preventDefault(); onMove(i, i + 1); }
    },
  });
  // Línea donde caerá: arriba de la fila destino si sube, abajo si baja.
  const rowStyle = i => {
    if (!drag) return null;
    if (i === drag.from) return { opacity: 0.45 };
    if (i === drag.to) return { boxShadow: drag.to < drag.from ? 'inset 0 2px 0 var(--accent)' : 'inset 0 -2px 0 var(--accent)' };
    return null;
  };
  const rowRef = i => el => { refs.current[i] = el; };
  return { handleProps, rowStyle, rowRef, dragging: Boolean(drag) };
}

export function DragHandle({ props, label }) {
  return (
    <button type="button" {...props} aria-label={`Mover ${label}`} title="Arrastra para mover (o ↑ ↓ con el teclado)"
      style={{ background: 'none', border: 'none', color: 'var(--text-5)', cursor: 'grab', fontSize: '15px', lineHeight: 1, padding: '4px 3px', touchAction: 'none', flexShrink: 0 }}>⠿</button>
  );
}

