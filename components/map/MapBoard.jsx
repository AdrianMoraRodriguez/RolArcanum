// Tablero del mapa: imagen con zoom y desplazamiento, cuadrícula, niebla de
// guerra (visión, explorado, paredes, luces), fichas que se arrastran, regla y
// señales. No guarda nada: avisa a quien lo usa (onMove, onPing, onFogShape…).
//
// Coordenadas: píxeles de la imagen original. El zoom solo cambia la vista.

import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useMovingLayer } from '../../hooks/useMovingLayer';
import { colorByKey } from '../../lib/enemies';
import { conePoints, decodeExplored, exploredAt, isVisibleAt, shapePolygon } from '../../lib/vision';
import { zonePolygon } from '../../lib/zones';
import { ZoneLayer } from './Zones';

const KIND_COLOR = { pc: '#e8b04a', npc: '#94a3b8', enemy: '#ef4444', companion: '#a78bfa' };
const LONG_PRESS_MS = 550;
const MOVE_SLOP = 6;
const RULER_LINGER_MS = 2500;

export const tokenColor = t => colorByKey(t.color)?.hex || KIND_COLOR[t.kind] || '#94a3b8';
const newId = () => Math.random().toString(36).slice(2, 10);

function initials(label) {
  const words = String(label || '?').trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
}

export function snapToGrid(x, y, grid, size = 1) {
  if (!grid?.enabled) return { x, y };
  const g = grid.size;
  const even = Math.round(size) === size && size % 2 === 0;
  const snap = (v, off) => (even
    ? off + Math.round((v - off) / g) * g
    : off + (Math.floor((v - off) / g) + 0.5) * g);
  return { x: snap(x, grid.offsetX), y: snap(y, grid.offsetY) };
}

// Esquina de casilla más cercana (para las paredes), si está cerca.
function snapCorner(p, grid, tol) {
  if (!grid?.enabled) return p;
  const g = grid.size;
  const q = { x: grid.offsetX + Math.round((p.x - grid.offsetX) / g) * g, y: grid.offsetY + Math.round((p.y - grid.offsetY) / g) * g };
  return Math.hypot(q.x - p.x, q.y - p.y) <= tol ? q : p;
}

function distToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

const pathOf = pts => (pts.length ? `M ${pts.map(p => `${p.x} ${p.y}`).join(' L ')} Z` : '');

// Forma a medio dibujar → forma guardable.
function draftShape(d, shape, coneAngle) {
  const { a, b } = d;
  if (shape === 'circle') return { type: 'circle', x: a.x, y: a.y, r: Math.hypot(b.x - a.x, b.y - a.y) };
  if (shape === 'cone') {
    return { type: 'cone', x: a.x, y: a.y, r: Math.hypot(b.x - a.x, b.y - a.y), dir: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, angle: coneAngle };
  }
  return { type: 'rect', x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

// Imagen del explorado (gris donde se ha visto) para la máscara de la niebla.
function useExploredImage(explored, dim) {
  return useMemo(() => {
    if (!explored || typeof document === 'undefined') return null;
    const layout = { cell: explored.cell, cols: explored.cols, rows: explored.rows };
    const bits = decodeExplored(explored, layout);
    const c = document.createElement('canvas');
    c.width = layout.cols;
    c.height = layout.rows;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(layout.cols, layout.rows);
    const v = Math.round(255 * dim);
    for (let row = 0; row < layout.rows; row++) {
      for (let col = 0; col < layout.cols; col++) {
        const i = (row * layout.cols + col) * 4;
        const seen = exploredAt(bits, layout, col, row);
        img.data[i] = img.data[i + 1] = img.data[i + 2] = seen ? v : 255;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return { url: c.toDataURL(), w: layout.cols * layout.cell, h: layout.rows * layout.cell };
  }, [explored, dim]);
}

const MapBoard = forwardRef(function MapBoard({
  imageUrl, grid, fog, walls = [], lights = [], vision = null, explored = null, tokens, isDM, me,
  mode, fogOp = 'reveal', fogShape = 'rect', coneAngle = 60, wallDoor = false, eraser = false,
  selectedId, selectedLightId, remoteDrags = {}, pings = [], movementFor,
  zones = [], effects = [], zoneTool = null, selectedZoneId = null, canEditZone = () => false, onZoneCreate, onZoneMove, onSelectZone,
  onSelect, onMove, onDragLive, onPing, onFogShape, onFogErase, onWallsChange, onLightsChange, onSelectLight, onSize, canMove,
}, ref) {
  const boxRef = useRef(null);
  const [img, setImg] = useState(null);             // { w, h }
  const [imgError, setImgError] = useState(false);
  const [view, setView] = useState({ x: 0, y: 0, s: 1 });
  // Durante el desplazamiento o el zoom, capa que mueve la tarjeta gráfica sin redibujar.
  const moving = useMovingLayer(view);
  const viewRef = useRef(view);
  viewRef.current = view;
  const [drag, setDrag] = useState(null);           // { id, x, y } (ficha o luz)
  const [ruler, setRuler] = useState(null);         // { a, b, from, done }
  const [draft, setDraft] = useState(null);         // forma que se dibuja { a, b }
  const [poly, setPoly] = useState(null);           // polígono o cadena de paredes [{x,y}]
  const [hover, setHover] = useState(null);
  const [zdraft, setZdraft] = useState(null);       // zona que se dibuja { a, b }
  const act = useRef(null);                         // gesto en curso
  const pointers = useRef(new Map());
  const lastLive = useRef(0);
  const fitted = useRef(false);
  const rulerTimer = useRef(null);

  const tokenPx = grid?.size || 70;
  const fogOn = Boolean(fog?.enabled);
  const exploredImg = useExploredImage(fogOn && fog.explore ? explored : null, isDM ? 0.45 : 0.62);

  const fit = useCallback(() => {
    const box = boxRef.current;
    if (!box || !img) return;
    const { width, height } = box.getBoundingClientRect();
    const s = Math.min(width / img.w, height / img.h) * 0.96;
    setView({ s, x: (width - img.w * s) / 2, y: (height - img.h * s) / 2 });
  }, [img]);

  useImperativeHandle(ref, () => ({
    fit,
    // Centro de lo que se ve ahora, en coordenadas del mapa.
    center: () => {
      const r = boxRef.current?.getBoundingClientRect();
      const v = viewRef.current;
      if (!r) return null;
      return { x: Math.round((r.width / 2 - v.x) / v.s), y: Math.round((r.height / 2 - v.y) / v.s) };
    },
    zoom: factor => {
      const box = boxRef.current?.getBoundingClientRect();
      if (!box) return;
      zoomAt(box.width / 2, box.height / 2, factor);
    },
  }), [fit]);

  // Imagen nueva: se encaja al cargar. Mientras carga, se sigue viendo la anterior.
  const lastUrl = useRef(imageUrl);
  useEffect(() => {
    if (lastUrl.current === imageUrl) return;
    lastUrl.current = imageUrl;
    fitted.current = false;
    setImgError(false);
    if (!imageUrl) setImg(null);
  }, [imageUrl]);
  useEffect(() => { if (img && !fitted.current) { fitted.current = true; fit(); } }, [img, fit]);
  useEffect(() => { if (img) onSize?.(img); }, [img]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onResize = () => fit();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fit]);

  // Al cambiar de herramienta se descarta lo que estuviera a medias.
  useEffect(() => { setPoly(null); setDraft(null); setRuler(null); setZdraft(null); }, [mode, fogShape]);

  // Esc: cancelar; Intro: cerrar el polígono / terminar la pared.
  const polyRef = useRef(poly);
  polyRef.current = poly;
  const finishPoly = useCallback(() => {
    const pts = polyRef.current;
    if (pts && mode === 'fog' && pts.length >= 3) onFogShape?.({ id: newId(), op: fogOp, type: 'poly', points: pts });
    setPoly(null);
  }, [mode, fogOp, onFogShape]);
  useEffect(() => {
    const onKey = e => {
      if (e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
      if (e.key === 'Escape') { setPoly(null); setDraft(null); setRuler(null); }
      if (e.key === 'Enter') finishPoly();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finishPoly]);

  const toWorld = (clientX, clientY) => {
    const r = boxRef.current.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (clientX - r.left - v.x) / v.s, y: (clientY - r.top - v.y) / v.s };
  };

  function zoomAt(px, py, factor) {
    setView(v => {
      const s = Math.max(0.05, Math.min(8, v.s * factor));
      const k = s / v.s;
      return { s, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    const onWheel = e => {
      e.preventDefault();
      const r = box.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, []);

  const clearLongPress = () => { if (act.current?.timer) { clearTimeout(act.current.timer); act.current.timer = null; } };

  const startPinch = () => {
    const [p1, p2] = [...pointers.current.values()];
    clearLongPress();
    const r = boxRef.current.getBoundingClientRect();
    act.current = { type: 'pinch', dist: Math.hypot(p1.x - p2.x, p1.y - p2.y), cx: (p1.x + p2.x) / 2 - r.left, cy: (p1.y + p2.y) / 2 - r.top, view: viewRef.current };
  };

  // Punto para paredes: a una esquina de casilla o al extremo de otra pared.
  const wallPoint = w => {
    const tol = 14 / viewRef.current.s;
    for (const x of walls) for (const p of [x.a, x.b]) if (Math.hypot(p.x - w.x, p.y - w.y) <= tol) return { x: p.x, y: p.y };
    return snapCorner(w, grid, Math.max(tol, (grid?.size || 70) * 0.25));
  };

  // Clic «limpio» (sin arrastrar) en las herramientas de clic.
  const onClickTool = (w, e) => {
    if (mode === 'walls') {
      if (eraser) {
        const tol = 10 / viewRef.current.s;
        const hit = walls.find(x => distToSegment(w, x.a, x.b) <= tol);
        if (hit) onWallsChange?.(walls.filter(x => x.id !== hit.id));
        return;
      }
      const p = wallPoint(w);
      if (!poly) { setPoly([p]); return; }
      const last = poly[poly.length - 1];
      if (Math.hypot(last.x - p.x, last.y - p.y) < 1) { setPoly(null); return; } // mismo punto: terminar
      onWallsChange?.([...walls, { id: newId(), a: last, b: p, door: wallDoor, open: false }]);
      setPoly(wallDoor ? null : [...poly, p]);                                     // las puertas van de una en una
      return;
    }
    if (mode === 'fog' && fogShape === 'poly' && !eraser) {
      if (poly && poly.length >= 3 && Math.hypot(poly[0].x - w.x, poly[0].y - w.y) <= 14 / viewRef.current.s) {
        onFogShape?.({ id: newId(), op: fogOp, type: 'poly', points: poly });
        setPoly(null);
      } else setPoly([...(poly || []), w]);
      return;
    }
    if (mode === 'fog' && eraser) {
      const shapes = fog?.shapes || [];
      for (let i = shapes.length - 1; i >= 0; i--) {
        const pts = shapePolygon(shapes[i]);
        if (pts.length >= 3 && pointInPoly(w, pts)) { onFogErase?.(shapes[i].id); return; }
      }
      return;
    }
    if (mode === 'lights') {
      const p = snapToGrid(w.x, w.y, grid);
      const l = { id: newId(), x: p.x, y: p.y, radius: 4, color: '#ffcf6e', on: true, cone: false, dir: 0, angle: 60 };
      onLightsChange?.([...lights, l]);
      onSelectLight?.(l.id);
    }
    void e;
  };

  const onPointerDown = e => {
    if (e.button !== undefined && e.button > 1) return;
    boxRef.current.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) { if (act.current?.type !== 'token' && act.current?.type !== 'light') startPinch(); return; }
    if (pointers.current.size > 2) return;

    const w = toWorld(e.clientX, e.clientY);

    // Ctrl / ⌘ / Alt + clic: señalar, con cualquier herramienta.
    if (e.ctrlKey || e.metaKey || e.altKey) { onPing?.(w.x, w.y); act.current = { type: 'done' }; return; }

    // Puertas: el DM las abre y cierra con un clic (salvo dibujando paredes).
    const doorEl = e.target.closest?.('[data-door]');
    if (doorEl && isDM && !(mode === 'walls' && !eraser)) {
      const id = doorEl.dataset.door;
      if (mode === 'walls' && eraser) onWallsChange?.(walls.filter(x => x.id !== id));
      else onWallsChange?.(walls.map(x => (x.id === id ? { ...x, open: !x.open } : x)));
      act.current = { type: 'done' };
      return;
    }

    const lightEl = e.target.closest?.('[data-light]');
    if (lightEl && isDM && mode === 'lights') {
      const l = lights.find(x => x.id === lightEl.dataset.light);
      if (l) {
        onSelectLight?.(l.id);
        act.current = { type: 'light', id: l.id, start: w, origin: { x: l.x, y: l.y }, moved: false, sx: e.clientX, sy: e.clientY };
        return;
      }
    }

    const tokenEl = e.target.closest?.('[data-token]');
    const token = tokenEl && tokens.find(t => t.id === tokenEl.dataset.token);

    if (mode === 'move' && token) {
      onSelect?.(token.id);
      if (canMove(token)) act.current = { type: 'token', id: token.id, start: w, origin: { x: token.x, y: token.y }, moved: false, sx: e.clientX, sy: e.clientY };
      else act.current = { type: 'pan', sx: e.clientX, sy: e.clientY, view: viewRef.current, moved: false };
      return;
    }
    if (mode === 'ruler') {
      clearTimeout(rulerTimer.current);
      setRuler({ a: w, b: w, from: token?.id || null });
      act.current = { type: 'ruler', a: w, from: token?.id || null };
      return;
    }
    if (mode === 'ping') { onPing?.(w.x, w.y); act.current = { type: 'done' }; return; }
    if (mode === 'zones') {
      const zoneEl = e.target.closest?.('[data-zone]');
      const z = zoneEl && zones.find(x => x.id === zoneEl.dataset.zone);
      if (z) {
        onSelectZone?.(z.id);
        act.current = canEditZone(z) && !z.attach
          ? { type: 'zone', id: z.id, start: w, origin: { x: z.x, y: z.y }, moved: false, sx: e.clientX, sy: e.clientY }
          : { type: 'done' };
        return;
      }
      // Desde una ficha, la zona sale de su centro (conos y líneas de un hechizo).
      const o = token ? { x: token.x, y: token.y } : zoneTool?.shape === 'circle' ? snapToGrid(w.x, w.y, grid, 2) : w;
      act.current = { type: 'zdraw', a: o, sx: e.clientX, sy: e.clientY, moved: false };
      return;
    }
    if (mode === 'fog' && isDM && !eraser && fogShape !== 'poly') { setDraft({ a: w, b: w }); act.current = { type: 'draw', a: w }; return; }

    // Herramientas de clic (paredes, luces, polígono, goma) y mover el mapa.
    const clickTool = isDM && (mode === 'walls' || mode === 'lights' || mode === 'fog');
    if (!token && !clickTool) onSelect?.(null);
    act.current = {
      type: 'pan', sx: e.clientX, sy: e.clientY, view: viewRef.current, moved: false, click: clickTool ? w : null,
      timer: clickTool ? null : setTimeout(() => {
        if (act.current?.type === 'pan' && !act.current.moved) { onPing?.(w.x, w.y); act.current = { type: 'done' }; try { navigator.vibrate?.(40); } catch { /* nada */ } }
      }, LONG_PRESS_MS),
    };
  };

  const onPointerMove = e => {
    if ((mode === 'walls' || (mode === 'fog' && fogShape === 'poly')) && poly) {
      const w = toWorld(e.clientX, e.clientY);
      setHover(mode === 'walls' ? wallPoint(w) : w);
    }
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const a = act.current;
    if (!a) return;

    if (a.type === 'pinch' && pointers.current.size >= 2) {
      const [p1, p2] = [...pointers.current.values()];
      const r = boxRef.current.getBoundingClientRect();
      const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const cx = (p1.x + p2.x) / 2 - r.left;
      const cy = (p1.y + p2.y) / 2 - r.top;
      const s = Math.max(0.05, Math.min(8, a.view.s * (dist / a.dist)));
      const k = s / a.view.s;
      setView({ s, x: cx - (a.cx - a.view.x) * k, y: cy - (a.cy - a.view.y) * k });
      return;
    }
    if (a.type === 'pan') {
      const dx = e.clientX - a.sx;
      const dy = e.clientY - a.sy;
      if (!a.moved && Math.hypot(dx, dy) > MOVE_SLOP) { a.moved = true; clearLongPress(); }
      if (a.moved) setView({ ...a.view, x: a.view.x + dx, y: a.view.y + dy });
      return;
    }
    if (a.type === 'zdraw') {
      if (!a.moved && Math.hypot(e.clientX - a.sx, e.clientY - a.sy) < MOVE_SLOP) return;
      a.moved = true;
      setZdraft({ a: a.a, b: toWorld(e.clientX, e.clientY) });
      return;
    }
    if (a.type === 'token' || a.type === 'light' || a.type === 'zone') {
      if (!a.moved && Math.hypot(e.clientX - a.sx, e.clientY - a.sy) < MOVE_SLOP) return;
      a.moved = true;
      const w = toWorld(e.clientX, e.clientY);
      const pos = { id: a.id, x: a.origin.x + (w.x - a.start.x), y: a.origin.y + (w.y - a.start.y) };
      setDrag(pos);
      if (a.type === 'token') {
        const now = Date.now();
        if (now - lastLive.current > 100) { lastLive.current = now; onDragLive?.(pos.id, pos.x, pos.y); }
      }
      return;
    }
    if (a.type === 'ruler') { setRuler({ a: a.a, b: toWorld(e.clientX, e.clientY), from: a.from }); return; }
    if (a.type === 'draw') setDraft({ a: a.a, b: toWorld(e.clientX, e.clientY) });
  };

  const onPointerUp = e => {
    pointers.current.delete(e.pointerId);
    const a = act.current;
    if (!a) return;
    if (a.type === 'pinch') { if (pointers.current.size < 2) act.current = null; return; }
    clearLongPress();
    if (a.type === 'token' && a.moved) {
      const w = toWorld(e.clientX, e.clientY);
      const t = tokens.find(x => x.id === a.id);
      const raw = { x: a.origin.x + (w.x - a.start.x), y: a.origin.y + (w.y - a.start.y) };
      const p = snapToGrid(raw.x, raw.y, grid, t?.size || 1);
      onMove?.(a.id, p.x, p.y);
      setDrag(null);
    }
    if (a.type === 'light' && a.moved) {
      const w = toWorld(e.clientX, e.clientY);
      const p = snapToGrid(a.origin.x + (w.x - a.start.x), a.origin.y + (w.y - a.start.y), grid);
      onLightsChange?.(lights.map(l => (l.id === a.id ? { ...l, x: p.x, y: p.y } : l)));
      setDrag(null);
    }
    if (a.type === 'zone' && a.moved) {
      const w = toWorld(e.clientX, e.clientY);
      const z = zones.find(x => x.id === a.id);
      const raw = { x: a.origin.x + (w.x - a.start.x), y: a.origin.y + (w.y - a.start.y) };
      const p = z?.shape === 'circle' ? snapToGrid(raw.x, raw.y, grid, 2) : raw;
      onZoneMove?.(a.id, Math.round(p.x), Math.round(p.y));
      setDrag(null);
    }
    if (a.type === 'zdraw') {
      if (a.moved) {
        const z = zoneFromDrag({ a: a.a, b: toWorld(e.clientX, e.clientY) });
        if (z) onZoneCreate?.(z);
      } else onSelectZone?.(null);
      setZdraft(null);
    }
    if (a.type === 'pan' && !a.moved && a.click) onClickTool(a.click, e);
    if (a.type === 'draw' && draft) {
      const s = draftShape(draft, fogShape, coneAngle);
      const big = s.type === 'rect' ? s.w > 4 && s.h > 4 : s.r > 4;
      if (big) onFogShape?.({ id: newId(), op: fogOp, ...s });
      setDraft(null);
    }
    // La regla se queda un momento y luego desaparece.
    if (a.type === 'ruler') {
      setRuler(r => (r ? { ...r, done: true } : r));
      clearTimeout(rulerTimer.current);
      rulerTimer.current = setTimeout(() => setRuler(null), RULER_LINGER_MS);
    }
    if (pointers.current.size === 0) act.current = null;
  };

  // Doble clic: cerrar el polígono / terminar la cadena de paredes.
  const onDoubleClick = () => {
    if (mode === 'fog' && fogShape === 'poly') finishPoly();
    if (mode === 'walls') setPoly(null);
  };

  // Regla: casillas, unidades y acciones de movimiento (redondeadas hacia arriba).
  let rulerLabel = null;
  if (ruler) {
    const d = Math.hypot(ruler.b.x - ruler.a.x, ruler.b.y - ruler.a.y);
    const cells = d / (grid?.size || 70);
    const fmt = n => (Math.round(n * 10) / 10).toLocaleString('es-ES');
    const units = grid?.unit ? cells * grid.unit : null;
    const mv = movementFor?.(ruler.from);
    const parts = [`${fmt(cells)} ${Math.abs(cells - 1) < 0.05 ? 'casilla' : 'casillas'}`];
    if (units !== null) parts.push(`${fmt(units)} ${grid.unitLabel || ''}`.trim());
    if (units !== null && mv > 0 && d > 1) {
      const n = Math.max(1, Math.ceil(units / mv - 1e-9));
      parts.push(`🏃 ${n} ${n === 1 ? 'acción' : 'acciones'}`);
    }
    rulerLabel = parts.join(' · ');
  }

  const cell = grid?.size || 70;
  // Zona a partir de un arrastre: desde el origen, tamaño y dirección en casillas.
  function zoneFromDrag(d) {
    const len = Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y);
    if (!zoneTool) return null;
    const shape = zoneTool.shape || 'circle';
    const raw = shape === 'square' ? (len * 2) / cell : len / cell;
    const size = Math.max(0.5, Math.round(raw * 2) / 2);
    const dir = Math.round((Math.atan2(d.b.y - d.a.y, d.b.x - d.a.x) * 180) / Math.PI);
    return { effect: zoneTool.effect, shape, angle: zoneTool.angle, width: zoneTool.width, x: Math.round(d.a.x), y: Math.round(d.a.y), size, dir: ((dir % 360) + 360) % 360 };
  }

  const inv = 1 / view.s; // para que textos y bordes no se escalen con el zoom
  // Fichas que los jugadores no ven (marca para el DM), calculado una vez por
  // cambio de fichas o de visión, no en cada movimiento del ratón.
  const unseenIds = useMemo(() => new Set(isDM && fogOn
    ? tokens.filter(t => t.kind !== 'pc' && !t.hidden && !isVisibleAt({ x: t.x, y: t.y }, vision)).map(t => t.id)
    : []), [tokens, vision, isDM, fogOn]);
  // Polígono de cada zona: el del servidor (ya recortado por las paredes),
  // desplazado mientras se arrastra la zona o la ficha a la que va pegada.
  const posOf = id => {
    if (drag && drag.id === id) return drag;
    return remoteDrags[id] || null;
  };
  // Dónde está ahora el origen de la zona (ficha arrastrada, ficha movida o
  // la propia zona arrastrada) frente al origen con el que se calculó `poly`.
  const zoneNow = z => {
    if (drag && drag.id === z.id) return { x: drag.x, y: drag.y };
    if (z.attach) {
      const t = tokens.find(x => x.id === z.attach);
      if (t) return posOf(t.id) || { x: t.x, y: t.y };
    }
    return { x: z.x, y: z.y };
  };
  const zoneShift = z => {
    const from = z.origin || { x: z.x, y: z.y };
    const now = zoneNow(z);
    return { dx: now.x - from.x, dy: now.y - from.y };
  };
  const zonePolyFor = z => {
    if (!z.poly) return zonePolygon({ ...z, clip: false }, { cell, tokens, drags: drag ? { ...remoteDrags, [drag.id]: drag } : remoteDrags });
    const base = z.poly;
    const { dx, dy } = zoneShift(z);
    return dx || dy ? base.map(p => ({ x: p.x + dx, y: p.y + dy })) : base;
  };
  const zoneLabelFor = (z, pts) => {
    if (z.shape === 'circle' || z.shape === 'square') return zoneNow(z);
    const c = pts.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
    return { x: c.x / pts.length, y: c.y / pts.length };
  };
  let zdraftView = null;
  if (zdraft) {
    const z = zoneFromDrag(zdraft);
    if (z) {
      const pts = zonePolygon({ ...z, clip: false }, { cell });
      const unit = grid?.unit ? ` · ${Math.round(z.size * grid.unit * 10) / 10} ${grid.unitLabel || ''}` : '';
      zdraftView = { effect: z.effect, pts, label: z.shape === 'circle' || z.shape === 'square' ? { x: z.x, y: z.y } : zdraft.b, text: `${z.size} ${z.size === 1 ? 'casilla' : 'casillas'}${unit}` };
    }
  }
  const ordered = [...tokens].sort((a, b) => (a.defeated - b.defeated) || (a.id === drag?.id) - (b.id === drag?.id));
  const blur = Math.max(2, (grid?.size || 70) / 8);
  const drawingTool = mode === 'ruler' || mode === 'ping' || mode === 'zones' || (isDM && (mode === 'fog' || mode === 'walls' || mode === 'lights'));
  const showWalls = isDM && (mode === 'walls' || (fogOn && mode === 'fog'));
  // La niebla (máscara con desenfoque, lo más caro de dibujar) no se rehace al
  // arrastrar fichas, medir o mover el mapa: solo si cambia lo que se ve.
  const fogLayer = useMemo(() => (img && fogOn && vision ? (

          <svg width={img.w} height={img.h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', zIndex: 40, overflow: 'visible', willChange: 'transform' }}>
            <defs>
              <filter id="arcanum-fog-soft" x="-5%" y="-5%" width="110%" height="110%">
                <feGaussianBlur stdDeviation={blur} />
              </filter>
              <clipPath id="arcanum-fog-sight" clipPathUnits="userSpaceOnUse">
                {(vision.sight || []).map((pts, i) => <path key={`s${i}`} d={pathOf(pts)} />)}
              </clipPath>
              <mask id="arcanum-fog" maskUnits="userSpaceOnUse" x="0" y="0" width={img.w} height={img.h}>
                <rect width={img.w} height={img.h} fill="#fff" />
                {exploredImg && <image href={exploredImg.url} x="0" y="0" width={exploredImg.w} height={exploredImg.h} preserveAspectRatio="none" />}
                <g filter="url(#arcanum-fog-soft)">
                  {vision.polygons.map((pts, i) => <path key={`v${i}`} d={pathOf(pts)} fill="#000" />)}
                  {vision.lit?.length > 0 && (
                    <g clipPath="url(#arcanum-fog-sight)">
                      {vision.lit.map((pts, i) => <path key={`l${i}`} d={pathOf(pts)} fill="#000" />)}
                    </g>
                  )}
                </g>
                {vision.reveals.map((pts, i) => <path key={`r${i}`} d={pathOf(pts)} fill="#000" />)}
                {vision.hides.map((pts, i) => <path key={`h${i}`} d={pathOf(pts)} fill="#fff" />)}
              </mask>
            </defs>
            <rect width={img.w} height={img.h} fill={isDM ? 'rgba(18,10,36,0.62)' : '#06050a'} mask="url(#arcanum-fog)" />
          </svg>

  ) : null), [img, fogOn, vision, exploredImg, blur, isDM]);

  return (
    <div
      ref={boxRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onDoubleClick}
      onContextMenu={e => { e.preventDefault(); if (poly) { if (mode === 'fog') finishPoly(); else setPoly(null); } }}
      style={{
        position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', userSelect: 'none',
        background: 'radial-gradient(circle at 50% 40%, #1a1626, #07060b)', borderRadius: '12px',
        cursor: drawingTool ? 'crosshair' : act.current?.type === 'pan' ? 'grabbing' : 'grab',
      }}
    >
      {!imageUrl && !isDM && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-5)', fontSize: '14px', padding: '20px', textAlign: 'center' }}>
          El mapa todavía no tiene imagen.
        </div>
      )}
      {imgError && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fca5a5', fontSize: '14px', padding: '20px', textAlign: 'center' }}>
          No se pudo cargar la imagen del mapa.
        </div>
      )}

      <div style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`, width: img?.w || 0, height: img?.h || 0, willChange: moving ? 'transform' : 'auto' }}>
        {imageUrl && (
          <img
            src={imageUrl} alt="" draggable={false} referrerPolicy="no-referrer"
            onLoad={e => {
              const w = e.currentTarget.naturalWidth;
              const h = e.currentTarget.naturalHeight;
              setImg(prev => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
            }}
            onError={() => setImgError(true)}
            style={{ position: 'absolute', left: 0, top: 0, display: 'block', pointerEvents: 'none', maxWidth: 'none' }}
          />
        )}

        {img && grid?.enabled && (
          <svg width={img.w} height={img.h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
            <defs>
              <pattern id="arcanum-grid" patternUnits="userSpaceOnUse" x={grid.offsetX} y={grid.offsetY} width={grid.size} height={grid.size}>
                <path d={`M ${grid.size} 0 L 0 0 0 ${grid.size}`} fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth={Math.max(1, inv)} />
              </pattern>
            </defs>
            <rect width={img.w} height={img.h} fill="url(#arcanum-grid)" />
          </svg>
        )}

        {/* Zonas (por debajo de fichas y niebla) */}
        {img && (zones.length > 0 || zdraft) && (
          <ZoneLayer
            zones={zones} effects={effects} cell={cell} inv={inv} selectedId={selectedZoneId}
            interactive={mode === 'zones'} canEdit={canEditZone} polyFor={zonePolyFor} labelFor={zoneLabelFor}
            draft={zdraftView}
          />
        )}

        {/* Fichas (cada una solo se vuelve a dibujar si cambia algo suyo) */}
        {img && ordered.map(t => {
          const remote = remoteDrags[t.id];
          const dragging = drag?.id === t.id;
          const pos = dragging ? drag : remote || t;
          const d = tokenPx * (t.size || 1);
          const selected = selectedId === t.id;
          return (
            <TokenView
              key={t.id} t={t} x={pos.x} y={pos.y} d={d} inv={inv}
              mine={(t.kind === 'pc' || t.kind === 'companion') && t.owner === me} selected={selected} dragging={dragging}
              grab={mode === 'move' && canMove(t)} unseen={unseenIds.has(t.id)}
              showLabel={d * view.s >= 26 || selected}
            />
          );
        })}

        {/* Niebla: oscuro, explorado en penumbra, visible despejado */}
        {fogLayer}

        {/* Los PJ siempre se ven, aunque estén en la niebla */}
        {img && fogOn && !isDM && tokens.filter(t => (t.kind === 'pc' || t.kind === 'companion') && !isVisibleAt({ x: t.x, y: t.y }, vision)).map(t => {
          const pos = drag?.id === t.id ? drag : remoteDrags[t.id] || t;
          const d = tokenPx * (t.size || 1);
          return (
            <div key={`fog-${t.id}`} data-token={t.id} title={t.label} style={{
              position: 'absolute', left: pos.x - d / 2, top: pos.y - d / 2, width: d, height: d, zIndex: 41, borderRadius: '50%',
              border: `${Math.max(3, d * 0.06)}px solid ${tokenColor(t)}`, boxSizing: 'border-box',
              background: t.image ? `#111 center / cover no-repeat url("${t.image}")` : `radial-gradient(circle at 35% 30%, ${tokenColor(t)}, #111)`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontSize: d * 0.34,
            }}>{!t.image && initials(t.label)}</div>
          );
        })}

        {/* DM: formas de la niebla (al editarla), paredes, puertas y luces */}
        {img && isDM && mode === 'fog' && (
          <svg width={img.w} height={img.h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', zIndex: 42, overflow: 'visible' }}>
            {(fog?.shapes || []).map(s => (
              <path key={s.id} d={pathOf(shapePolygon(s))} fill={s.op === 'reveal' ? 'rgba(163,230,53,0.08)' : 'rgba(248,113,113,0.12)'}
                stroke={s.op === 'reveal' ? '#a3e635' : '#f87171'} strokeWidth={2 * inv} strokeDasharray={`${6 * inv} ${4 * inv}`} />
            ))}
          </svg>
        )}
        {img && isDM && (showWalls || walls.some(w => w.door)) && (
          <svg width={img.w} height={img.h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', zIndex: 43, overflow: 'visible' }}>
            {walls.map(w => (w.door ? (
              <line key={w.id} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke={w.open ? '#86efac' : '#f59e0b'} strokeWidth={5 * inv}
                strokeDasharray={w.open ? `${6 * inv} ${5 * inv}` : 'none'} strokeLinecap="round" opacity={showWalls ? 1 : 0.85} />
            ) : showWalls && (
              <line key={w.id} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="#38bdf8" strokeWidth={4 * inv} strokeLinecap="round" />
            )))}
            {showWalls && walls.filter(w => !w.door).flatMap(w => [w.a, w.b]).map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={3.5 * inv} fill="#38bdf8" />)}
          </svg>
        )}
        {/* Botón de cada puerta (abrir / cerrar) */}
        {img && isDM && walls.filter(w => w.door).map(w => (
          <button key={`d-${w.id}`} type="button" data-door={w.id} title={w.open ? 'Puerta abierta (clic: cerrar)' : 'Puerta cerrada (clic: abrir)'} style={{
            position: 'absolute', left: (w.a.x + w.b.x) / 2, top: (w.a.y + w.b.y) / 2, zIndex: 44,
            transform: `translate(-50%, -50%) scale(${inv})`, width: 26, height: 26, borderRadius: '50%', padding: 0, cursor: 'pointer',
            background: 'rgba(12,10,20,0.92)', border: `2px solid ${w.open ? '#86efac' : '#f59e0b'}`, fontSize: '13px', lineHeight: 1,
          }}>{w.open ? '🔓' : '🚪'}</button>
        ))}
        {img && isDM && (mode === 'lights' || lights.length > 0) && lights.map(l => {
          const pos = drag?.id === l.id ? drag : l;
          const selected = selectedLightId === l.id;
          const cell = grid?.size || 70;
          return (
            <div key={l.id}>
              {(mode === 'lights' || selected) && (
                <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 44 }} width="1" height="1">
                  <path d={l.cone ? pathOf(conePoints(pos.x, pos.y, l.radius * cell, l.dir, l.angle)) : pathOf(shapePolygon({ type: 'circle', x: pos.x, y: pos.y, r: l.radius * cell }))}
                    fill={l.on ? `${l.color}18` : 'none'} stroke={l.on ? l.color : '#6b7280'} strokeWidth={(selected ? 2.5 : 1.5) * inv} strokeDasharray={l.on ? 'none' : `${5 * inv} ${4 * inv}`} />
                </svg>
              )}
              <div data-light={l.id} title="Luz" style={{
                position: 'absolute', left: pos.x, top: pos.y, zIndex: 45, transform: `translate(-50%, -50%) scale(${inv})`,
                width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: '16px',
                cursor: mode === 'lights' ? 'move' : 'default', pointerEvents: mode === 'lights' ? 'auto' : 'none',
                background: l.on ? `radial-gradient(circle, ${l.color}, rgba(12,10,20,0.9) 70%)` : 'rgba(12,10,20,0.85)',
                border: `2px solid ${selected ? '#fff' : l.on ? l.color : '#6b7280'}`, opacity: mode === 'lights' || selected ? 1 : 0.7,
              }}>{l.on ? '💡' : '🌑'}</div>
            </div>
          );
        })}

        {/* Lo que se está dibujando */}
        {draft && (
          <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 46 }} width="1" height="1">
            <path d={pathOf(shapePolygon(draftShape(draft, fogShape, coneAngle)))} fill={fogOp === 'reveal' ? 'rgba(163,230,53,0.14)' : 'rgba(248,113,113,0.16)'}
              stroke={fogOp === 'reveal' ? '#a3e635' : '#f87171'} strokeWidth={2 * inv} strokeDasharray={`${8 * inv} ${5 * inv}`} />
          </svg>
        )}
        {poly && (
          <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 46 }} width="1" height="1">
            <polyline points={[...poly, ...(hover ? [hover] : [])].map(p => `${p.x},${p.y}`).join(' ')} fill={mode === 'fog' ? (fogOp === 'reveal' ? 'rgba(163,230,53,0.12)' : 'rgba(248,113,113,0.14)') : 'none'}
              stroke={mode === 'walls' ? (wallDoor ? '#f59e0b' : '#38bdf8') : fogOp === 'reveal' ? '#a3e635' : '#f87171'} strokeWidth={3 * inv} strokeDasharray={`${8 * inv} ${5 * inv}`} />
            {poly.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={(i === 0 ? 7 : 4) * inv} fill={i === 0 ? '#fff' : '#38bdf8'} />)}
          </svg>
        )}

        {/* Señales */}
        {pings.map(p => (
          <div key={p.id} style={{ position: 'absolute', left: p.x, top: p.y, zIndex: 50, pointerEvents: 'none' }}>
            {[0, 0.5].map(delay => (
              <div key={delay} style={{
                position: 'absolute', left: -60 * inv, top: -60 * inv, width: 120 * inv, height: 120 * inv, borderRadius: '50%',
                border: `${4 * inv}px solid ${p.color || '#fbbf24'}`, animation: `arcanum-ping 1.2s ease-out ${delay}s 2 both`,
              }} />
            ))}
            <div style={{ position: 'absolute', left: -7 * inv, top: -7 * inv, width: 14 * inv, height: 14 * inv, borderRadius: '50%', background: p.color || '#fbbf24', boxShadow: `0 0 ${12 * inv}px ${p.color || '#fbbf24'}` }} />
            {p.by && (
              <div style={{ position: 'absolute', left: 0, top: 14 * inv, transform: `translateX(-50%) scale(${inv})`, transformOrigin: 'top center', whiteSpace: 'nowrap', padding: '2px 8px', borderRadius: '99px', background: 'rgba(8,6,14,0.85)', color: '#fff', fontSize: '12px', fontWeight: 700 }}>
                {p.by}
              </div>
            )}
          </div>
        ))}

        {/* Regla */}
        {ruler && (
          <div style={{ opacity: ruler.done ? 0.85 : 1, transition: 'opacity 0.3s' }}>
            <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 60 }} width="1" height="1">
              <line x1={ruler.a.x} y1={ruler.a.y} x2={ruler.b.x} y2={ruler.b.y} stroke="#fde047" strokeWidth={3 * inv} strokeDasharray={`${10 * inv} ${6 * inv}`} />
              <circle cx={ruler.a.x} cy={ruler.a.y} r={6 * inv} fill="#fde047" />
              <circle cx={ruler.b.x} cy={ruler.b.y} r={6 * inv} fill="#fde047" />
            </svg>
            <div style={{
              position: 'absolute', left: (ruler.a.x + ruler.b.x) / 2, top: (ruler.a.y + ruler.b.y) / 2, zIndex: 61, pointerEvents: 'none',
              transform: `translate(-50%, -130%) scale(${inv})`, transformOrigin: 'center', whiteSpace: 'nowrap',
              padding: '4px 10px', borderRadius: '8px', background: 'rgba(8,6,14,0.9)', color: '#fde047', fontWeight: 800, fontSize: '14px', border: '1px solid #fde047',
            }}>{rulerLabel}</div>
          </div>
        )}
      </div>
      <style>{`
        @keyframes arcanum-ping { from { transform: scale(0.2); opacity: 1; } to { transform: scale(1); opacity: 0; } }
        @keyframes arcanum-mine { 0%, 100% { transform: scale(1); opacity: 0.7; } 50% { transform: scale(1.08); opacity: 0.25; } }
      `}</style>
    </div>
  );
});

// Una ficha. Con memo: al arrastrar una, las demás no se vuelven a dibujar.
const TokenView = memo(function TokenView({ t, x, y, d, inv, mine, selected, dragging, grab, unseen, showLabel }) {
  const color = tokenColor(t);
  return (
    <div
      data-token={t.id}
      title={unseen ? `${t.label} (los jugadores no la ven)` : t.label}
      style={{
        position: 'absolute', left: x - d / 2, top: y - d / 2, width: d, height: d,
        transition: dragging ? 'none' : 'left 0.18s ease-out, top 0.18s ease-out',
        cursor: grab ? 'grab' : 'inherit', zIndex: dragging ? 30 : t.defeated ? 1 : 10,
        opacity: t.hidden ? 0.5 : 1,
      }}
    >
      <div style={{
        width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', boxSizing: 'border-box',
        border: `${Math.max(3, d * 0.06)}px ${t.hidden ? 'dashed' : 'solid'} ${color}`,
        background: t.image ? `#111 center / cover no-repeat url("${t.image}")` : `radial-gradient(circle at 35% 30%, ${color}, #111)`,
        boxShadow: selected ? `0 0 0 ${3 * inv}px #fff, 0 0 ${18 * inv}px ${color}` : `0 ${3 * inv}px ${10 * inv}px rgba(0,0,0,0.6)`,
        filter: t.defeated ? 'grayscale(1) brightness(0.6)' : 'none',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#fff', fontWeight: 800, fontSize: d * 0.34, textShadow: '0 1px 3px rgba(0,0,0,0.8)',
      }}>
        {!t.image && initials(t.label)}
      </div>
      {t.defeated && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: d * 0.5, pointerEvents: 'none' }}>💀</div>}
      {t.companion?.hp && t.companion.hp.max > 0 && (
        <div style={{ position: 'absolute', left: '12%', right: '12%', bottom: -Math.max(2, d * 0.04), height: Math.max(3, d * 0.07), borderRadius: 99, background: 'rgba(0,0,0,0.7)', overflow: 'hidden', pointerEvents: 'none' }}>
          <div style={{ width: `${Math.max(0, Math.min(100, (t.companion.hp.current / t.companion.hp.max) * 100))}%`, height: '100%', background: t.companion.hp.current / t.companion.hp.max > 0.5 ? '#22c55e' : t.companion.hp.current / t.companion.hp.max > 0.25 ? '#f59e0b' : '#ef4444' }} />
        </div>
      )}
      {t.companion?.conditions?.length > 0 && (
        <div title={t.companion.conditions.join(', ')} style={{ position: 'absolute', left: -d * 0.08, top: -d * 0.08, minWidth: Math.max(12, d * 0.3), height: Math.max(12, d * 0.3), borderRadius: 99, background: '#b91c1c', color: '#fff', fontSize: Math.max(9, d * 0.18), fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', border: '1px solid #fff' }}>{t.companion.conditions.length}</div>
      )}
      {t.light?.on && <div style={{ position: 'absolute', right: -d * 0.08, top: -d * 0.08, fontSize: Math.max(10, d * 0.28), pointerEvents: 'none', filter: 'drop-shadow(0 0 4px #fbbf24)' }}>🔥</div>}
      {mine && !t.defeated && (
        <div style={{ position: 'absolute', inset: -d * 0.12, borderRadius: '50%', border: `${2 * inv}px solid ${color}`, opacity: 0.7, animation: 'arcanum-mine 2s ease-in-out infinite', pointerEvents: 'none' }} />
      )}
      {showLabel && <div style={{
        position: 'absolute', left: '50%', top: '100%', transform: `translate(-50%, ${3 * inv}px) scale(${inv})`, transformOrigin: 'top center',
        whiteSpace: 'nowrap', padding: '1px 7px', borderRadius: '99px', fontSize: '12px', fontWeight: 700,
        background: 'rgba(8,6,14,0.82)', color: '#fff', border: `1px solid ${color}`, pointerEvents: 'none',
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      }}>
        {t.label}{t.hidden ? ' · oculta' : unseen ? ' · 🌫️' : ''}
      </div>}
    </div>
  );
});

function pointInPoly(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export default MapBoard;
