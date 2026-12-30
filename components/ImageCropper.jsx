// Encajar una foto antes de subirla: se arrastra para moverla y se acerca o
// aleja (rueda, pellizco o la barra). Debajo, cómo quedará donde se usa.
//   aspects: [['1:1', 1], ['4:3', 4 / 3], …] · el primero es el de partida.
//   round: el marco es un círculo (foto de perfil).
// onDone(file) recibe la imagen ya recortada; «Subir sin recortar» la da tal cual.

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Modal } from './ui';

const OUT_MAX = 1200; // lado mayor de la imagen recortada

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* probar con <img> */ }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Mantiene la foto cubriendo todo el marco.
function bound(v, img, box) {
  const s = Math.max(v.s, Math.max(box.w / img.w, box.h / img.h));
  const w = img.w * s, h = img.h * s;
  return { s, x: clamp(v.x, box.w - w, 0), y: clamp(v.y, box.h - h, 0) };
}

export default function ImageCropper({ file, aspects = [['1:1', 1]], round = false, previews = [], onCancel, onDone }) {
  const [img, setImg] = useState(null);        // { w, h, src, bitmap }
  const [error, setError] = useState(null);
  const [aspect, setAspect] = useState(aspects[0][1]);
  const [view, setView] = useState(null);       // { x, y, s } en píxeles del marco
  const [busy, setBusy] = useState(false);
  const pointers = useRef(new Map());
  const gesture = useRef(null);

  const boxW = typeof window !== 'undefined' ? Math.max(200, Math.min(360, window.innerWidth - 96, window.innerHeight * 0.42)) : 360;
  const box = aspect >= 1 ? { w: boxW, h: Math.round(boxW / aspect) } : { w: Math.round(boxW * aspect * 1.2), h: Math.round(boxW * 1.2) };
  const minS = img ? Math.max(box.w / img.w, box.h / img.h) : 1;

  useEffect(() => {
    let alive = true;
    let src = null;
    (async () => {
      try {
        const bitmap = await decode(file);
        src = URL.createObjectURL(file);
        if (alive) setImg({ w: bitmap.width || bitmap.naturalWidth, h: bitmap.height || bitmap.naturalHeight, src, bitmap });
      } catch { if (alive) setError('No se puede abrir esa imagen aquí. Puedes subirla sin recortar.'); }
    })();
    return () => { alive = false; if (src) URL.revokeObjectURL(src); };
  }, [file]);

  // Al cargar o cambiar de proporción: centrada y cubriendo el marco.
  useEffect(() => {
    if (!img) return;
    const s = Math.max(box.w / img.w, box.h / img.h);
    setView({ s, x: (box.w - img.w * s) / 2, y: (box.h - img.h * s) / 2 });
  }, [img, aspect]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomTo = useCallback((s, cx = box.w / 2, cy = box.h / 2) => {
    setView(v => {
      if (!v || !img) return v;
      const ns = clamp(s, minS, minS * 8);
      const k = ns / v.s;
      return bound({ s: ns, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }, img, box);
    });
  }, [img, minS, box.w, box.h]); // eslint-disable-line react-hooks/exhaustive-deps

  const local = e => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onDown = e => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
    const pts = [...pointers.current.values()];
    gesture.current = pts.length >= 2
      ? { type: 'pinch', d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), s: view.s }
      : { type: 'pan', p: pts[0], v: view };
  };
  const onMove = e => {
    if (!pointers.current.has(e.pointerId) || !gesture.current || !img) return;
    pointers.current.set(e.pointerId, local(e));
    const pts = [...pointers.current.values()];
    const g = gesture.current;
    if (g.type === 'pinch' && pts.length >= 2) {
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      zoomTo(g.s * (d / g.d), (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
    } else if (g.type === 'pan') {
      const p = pts[0];
      setView(bound({ s: g.v.s, x: g.v.x + p.x - g.p.x, y: g.v.y + p.y - g.p.y }, img, box));
    }
  };
  const onUp = e => {
    pointers.current.delete(e.pointerId);
    const pts = [...pointers.current.values()];
    gesture.current = pts.length === 1 ? { type: 'pan', p: pts[0], v: view } : null;
  };
  const onWheel = e => {
    if (!view) return;
    const p = local(e);
    zoomTo(view.s * (e.deltaY < 0 ? 1.1 : 1 / 1.1), p.x, p.y);
  };
  const nudge = (dx, dy) => setView(v => (v && img ? bound({ ...v, x: v.x + dx, y: v.y + dy }, img, box) : v));

  // Recorta en un canvas y devuelve un archivo nuevo.
  const apply = async () => {
    if (!img || !view) return;
    setBusy(true);
    try {
      const sx = -view.x / view.s, sy = -view.y / view.s;
      const sw = box.w / view.s, sh = box.h / view.s;
      const scale = Math.min(1, OUT_MAX / Math.max(sw, sh));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(sw * scale));
      c.height = Math.max(1, Math.round(sh * scale));
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img.bitmap, sx, sy, sw, sh, 0, 0, c.width, c.height);
      // Con transparencia posible (PNG, WebP), se mantiene; si no, JPEG.
      const alpha = /png|webp|gif/i.test(file.type || file.name);
      const type = alpha ? 'image/png' : 'image/jpeg';
      const blob = await new Promise(r => c.toBlob(r, type, 0.9));
      const stem = String(file.name || 'imagen').replace(/\.[^.]+$/, '') || 'imagen';
      await onDone(new File([blob], `${stem}.${alpha ? 'png' : 'jpg'}`, { type }));
    } finally { setBusy(false); }
  };

  // Esc cierra solo el recorte (no la ventana de debajo, si la hay).
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') { e.stopImmediatePropagation(); if (!busy) onCancel(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [busy, onCancel]);

  const imgStyle = v => (v ? { position: 'absolute', left: v.x, top: v.y, width: img.w * v.s, height: img.h * v.s, maxWidth: 'none', userSelect: 'none', pointerEvents: 'none' } : { display: 'none' });

  // Fuera de cualquier otra ventana (una ventana dentro de otra se descuadra).
  return createPortal((
    <Modal open onClose={busy ? undefined : onCancel} title="Encaja la imagen" width={440}>
      {error ? (
        <div style={{ color: 'var(--text-4)', fontSize: 13.5, marginBottom: 14 }}>{error}</div>
      ) : (
        <>
          {aspects.length > 1 && (
            <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
              {aspects.map(([label, a]) => (
                <button key={label} type="button" onClick={() => setAspect(a)} aria-pressed={aspect === a} style={{
                  padding: '4px 12px', borderRadius: 99, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                  border: `1px solid ${aspect === a ? 'var(--accent)' : 'var(--border)'}`, background: aspect === a ? 'color-mix(in srgb, var(--accent) 16%, transparent)' : 'transparent', color: 'var(--text-2)',
                }}>{label}</button>
              ))}
            </div>
          )}
          <div
            data-cropper
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}
            tabIndex={0} aria-label="Arrastra para mover la imagen; rueda o pellizco para acercar"
            onKeyDown={e => {
              const k = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
              if (k) { e.preventDefault(); nudge(...k); }
              if (e.key === '+') zoomTo(view.s * 1.1);
              if (e.key === '-') zoomTo(view.s / 1.1);
            }}
            style={{
              position: 'relative', width: box.w, height: box.h, margin: '0 auto', overflow: 'hidden', touchAction: 'none', cursor: 'grab',
              borderRadius: round ? '50%' : 12, outline: '2px solid var(--accent)', outlineOffset: 2,
              background: 'repeating-conic-gradient(#2a2633 0% 25%, #1c1923 0% 50%) 50% / 18px 18px',
            }}
          >
            {img && <img src={img.src} alt="" draggable={false} style={imgStyle(view)} />}
            {!img && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-5)', fontSize: 13 }}>Cargando…</div>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '14px auto 0', maxWidth: box.w }}>
            <span aria-hidden style={{ color: 'var(--text-5)' }}>➖</span>
            <input type="range" min={1} max={8} step={0.01} value={view ? view.s / minS : 1} aria-label="Zoom"
              onChange={e => zoomTo(minS * Number(e.target.value))} style={{ flex: 1, accentColor: 'var(--accent)' }} />
            <span aria-hidden style={{ color: 'var(--text-5)' }}>➕</span>
          </div>
          <div style={{ color: 'var(--text-6)', fontSize: 12, textAlign: 'center', marginTop: 6 }}>Arrastra para moverla · rueda o pellizca para acercar</div>
          {previews.length > 0 && img && view && (
            <div style={{ display: 'flex', gap: 14, justifyContent: 'center', alignItems: 'flex-end', marginTop: 14, flexWrap: 'wrap' }}>
              {previews.map(p => {
                // Cómo se verá recortada a otra proporción (centrada sobre lo elegido).
                const ph = p.h, pw = p.w;
                const k = Math.max(pw / box.w, ph / box.h);
                const ox = (pw - box.w * k) / 2, oy = (ph - box.h * k) / 2;
                return (
                  <div key={p.label} style={{ textAlign: 'center' }}>
                    <div style={{ position: 'relative', width: pw, height: ph, overflow: 'hidden', borderRadius: p.round ? '50%' : 8, border: '1px solid var(--border)', background: 'var(--bg-hover)' }}>
                      <img src={img.src} alt="" style={{ position: 'absolute', left: ox + view.x * k, top: oy + view.y * k, width: img.w * view.s * k, height: img.h * view.s * k, maxWidth: 'none' }} />
                    </div>
                    <div style={{ color: 'var(--text-6)', fontSize: 11, marginTop: 4 }}>{p.label}</div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', marginTop: 18 }}>
        <button type="button" onClick={() => onDone(file)} disabled={busy} style={{ marginRight: 'auto', background: 'none', border: 'none', padding: '4px 0', color: 'var(--text-5)', fontSize: 12.5, textDecoration: 'underline', cursor: 'pointer' }}>Subir sin recortar</button>
        <Button onClick={onCancel} disabled={busy}>Cancelar</Button>
        {!error && <Button variant="primary" onClick={apply} disabled={busy || !view}>{busy ? 'Subiendo…' : '✓ Aplicar'}</Button>}
      </div>
    </Modal>
  ), document.body);
}
