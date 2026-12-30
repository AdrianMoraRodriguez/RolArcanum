// Zonas del combate: áreas con nombre y aspecto (fuego, humo, hielo…) que se
// recortan con las paredes. Pueden tapar la visión (humo, oscuridad),
// iluminar (fuego, luz), durar unas rondas y moverse pegadas a una ficha.
// Isomorfo: lo usan el servidor (visión) y el navegador (dibujo).

import { circlePoints, conePoints, visibilityPolygon } from './vision';

const DEG = Math.PI / 180;

// ── Efectos ─────────────────────────────────────────────────────────────────
// Aspecto de una zona. Los de serie están siempre; los propios de la campaña
// los crea el DM, o los propone un jugador y el DM los acepta.
export const PATTERNS = {
  solid: 'Liso',
  flames: 'Llamas',
  smoke: 'Humo',
  frost: 'Escarcha',
  bubbles: 'Burbujas',
  sparkle: 'Destellos',
  waves: 'Ondas',
  bolts: 'Rayos',
  hatch: 'Rayado',
  runes: 'Runas',
};

export const BUILTIN_EFFECTS = [
  { id: 'fuego', name: 'Fuego', emoji: '🔥', color: '#f97316', pattern: 'flames', opacity: 0.45, light: true },
  { id: 'humo', name: 'Humo', emoji: '💨', color: '#9ca3af', pattern: 'smoke', opacity: 0.7, opaque: true },
  { id: 'oscuridad', name: 'Oscuridad mágica', emoji: '🌑', color: '#0b0614', pattern: 'smoke', opacity: 0.85, opaque: true },
  { id: 'luz', name: 'Luz', emoji: '✨', color: '#fde047', pattern: 'sparkle', opacity: 0.25, light: true },
  { id: 'hielo', name: 'Hielo', emoji: '❄️', color: '#67e8f9', pattern: 'frost', opacity: 0.4 },
  { id: 'veneno', name: 'Veneno', emoji: '☠️', color: '#84cc16', pattern: 'bubbles', opacity: 0.4 },
  { id: 'acido', name: 'Ácido', emoji: '🧪', color: '#a3e635', pattern: 'bubbles', opacity: 0.45 },
  { id: 'rayo', name: 'Relámpago', emoji: '⚡', color: '#facc15', pattern: 'bolts', opacity: 0.4, light: true },
  { id: 'agua', name: 'Agua', emoji: '🌊', color: '#3b82f6', pattern: 'waves', opacity: 0.4 },
  { id: 'magia', name: 'Magia', emoji: '🔮', color: '#a855f7', pattern: 'runes', opacity: 0.35 },
  { id: 'sagrado', name: 'Sagrado', emoji: '🌟', color: '#fbbf24', pattern: 'sparkle', opacity: 0.35, light: true },
  { id: 'terreno', name: 'Terreno difícil', emoji: '🪨', color: '#a16207', pattern: 'hatch', opacity: 0.35 },
  { id: 'zona', name: 'Zona', emoji: '⭕', color: '#ef4444', pattern: 'solid', opacity: 0.22 },
].map(e => ({ ...e, opaque: Boolean(e.opaque), light: Boolean(e.light), builtin: true, status: 'approved' }));

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v, min, max, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const color = v => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : '#ef4444');
const BUILTINS = BUILTIN_EFFECTS.map(e => ({ opaque: false, light: false, ...e, builtin: true, status: 'approved', owner: '' }));

export const newZoneId = () => `z${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function normalizeEffect(raw, owner) {
  if (!raw || typeof raw !== 'object') return null;
  const name = str(raw.name, 40);
  if (!name) return null;
  return {
    id: /^[a-z0-9_-]{1,40}$/i.test(String(raw.id || '')) && !BUILTIN_EFFECTS.some(b => b.id === raw.id) ? String(raw.id) : `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name,
    emoji: str(raw.emoji, 8),
    color: color(raw.color),
    pattern: PATTERNS[raw.pattern] ? raw.pattern : 'solid',
    opacity: Math.round(num(raw.opacity, 0.1, 0.9, 0.4) * 100) / 100,
    opaque: raw.opaque === true,
    light: raw.light === true,
    owner: str(raw.owner, 40) || owner || '',
    status: raw.status === 'approved' ? 'approved' : 'pending',
  };
}

export function normalizeEffects(list) {
  return (Array.isArray(list) ? list : []).map(e => normalizeEffect(e, e?.owner)).filter(Boolean).slice(0, 200);
}

// Efectos que puede usar cada uno: los de serie, los aceptados y, para el DM,
// también los pendientes (para verlos antes de aceptarlos). Cada jugador ve
// los suyos pendientes, pero no puede usarlos hasta que los acepten.
export function effectsFor(custom, member) {
  const isDM = member.role === 'dm';
  return [
    ...BUILTINS,
    ...normalizeEffects(custom).filter(e => e.status === 'approved' || isDM || e.owner === member.username),
  ];
}

export function findEffect(id, custom) {
  return BUILTINS.find(e => e.id === id) || normalizeEffects(custom).find(e => e.id === id) || null;
}

// ── Zonas ───────────────────────────────────────────────────────────────────
export const SHAPES = { circle: 'Círculo', cone: 'Cono', square: 'Cuadrado', line: 'Línea' };

export function normalizeZone(raw, prev = null) {
  const z = { ...(prev || {}), ...(raw && typeof raw === 'object' ? raw : {}) };
  const rounds = z.rounds === null || z.rounds === '' || z.rounds === undefined ? null : Math.round(num(z.rounds, 1, 100, 1));
  return {
    id: /^[a-z0-9_-]{1,40}$/i.test(String(z.id || '')) ? String(z.id) : newZoneId(),
    name: str(z.name, 60),
    owner: str(z.owner, 40),
    effect: str(z.effect, 40) || 'zona',
    shape: SHAPES[z.shape] ? z.shape : 'circle',
    x: Math.round(num(z.x, -100000, 100000, 0)),
    y: Math.round(num(z.y, -100000, 100000, 0)),
    size: Math.round(num(z.size, 0.5, 60, 2) * 2) / 2,       // casillas: radio, largo o lado
    dir: Math.round(num(z.dir, -360, 720, 0)) % 360,
    angle: Math.round(num(z.angle, 10, 180, 60)),
    width: Math.round(num(z.width, 0.5, 10, 1) * 2) / 2,      // ancho de la línea, en casillas
    rounds,
    attach: z.attach ? str(String(z.attach), 60) : null,
    clip: z.clip !== false,
    hidden: z.hidden === true,
    // Copiado del efecto al ponerla (el servidor lo fija): así la visión no
    // necesita la lista de efectos.
    opaque: z.opaque === true,
    light: z.light === true,
  };
}

export function normalizeZones(list) {
  return (Array.isArray(list) ? list : []).map(z => normalizeZone(z)).slice(0, 100);
}

// Lo que recibe cada uno: los jugadores no reciben las zonas ocultas del DM.
export function zonesFor(zones, member) {
  return member.role === 'dm' ? zones : zones.filter(z => !z.hidden);
}

export function zoneOrigin(zone, tokens, drags) {
  if (zone.attach) {
    const t = (tokens || []).find(x => x.id === zone.attach);
    if (t) {
      const d = drags?.[t.id];
      return { x: d ? d.x : t.x, y: d ? d.y : t.y };
    }
  }
  return { x: zone.x, y: zone.y };
}

// Recorta un polígono (puede ser cóncavo) por otro convexo (Sutherland–Hodgman).
export function clipConvex(subject, clip) {
  let out = subject;
  const n = clip.length;
  // Orientación del recorte, para saber qué lado es «dentro».
  let area = 0;
  for (let i = 0; i < n; i++) { const a = clip[i], b = clip[(i + 1) % n]; area += a.x * b.y - b.x * a.y; }
  const sign = area >= 0 ? 1 : -1;
  for (let i = 0; i < n && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % n];
    const inside = p => sign * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) >= -1e-9;
    const cut = (p, q) => {
      const dx = q.x - p.x, dy = q.y - p.y;
      const den = (b.x - a.x) * dy - (b.y - a.y) * dx;
      const t = Math.abs(den) < 1e-12 ? 0 : -((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / den;
      return { x: p.x + dx * t, y: p.y + dy * t };
    };
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j], q = input[(j + 1) % input.length];
      const pin = inside(p), qin = inside(q);
      if (pin) out.push(p);
      if (pin !== qin) out.push(cut(p, q));
    }
  }
  return out;
}

// Polígono base de la zona (sin paredes).
function rawPolygon(zone, o, cell) {
  const L = zone.size * cell;
  const a = zone.dir * DEG;
  if (zone.shape === 'circle') return circlePoints(o.x, o.y, L, 48);
  if (zone.shape === 'cone') return conePoints(o.x, o.y, L, zone.dir, zone.angle, 24);
  const ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
  if (zone.shape === 'square') {
    const h = L / 2;
    return [[-h, -h], [h, -h], [h, h], [-h, h]].map(([p, q]) => ({ x: o.x + ux * p + vx * q, y: o.y + uy * p + vy * q }));
  }
  const w = (zone.width * cell) / 2; // línea: sale de la ficha hacia `dir`
  return [[0, -w], [L, -w], [L, w], [0, w]].map(([p, q]) => ({ x: o.x + ux * p + vx * q, y: o.y + uy * p + vy * q }));
}

// Polígono final, recortado por las paredes vistas desde su origen (lo que
// la zona «alcanza» sin atravesar muros ni puertas cerradas).
export function zonePolygon(zone, { cell = 70, segments = [], tokens = [], drags = null } = {}) {
  const o = zoneOrigin(zone, tokens, drags);
  const base = rawPolygon(zone, o, cell);
  if (!zone.clip || !segments.length) return base;
  const L = zone.size * cell;
  if (zone.shape === 'circle') return visibilityPolygon(o, L, segments, null, 72);
  if (zone.shape === 'cone') return visibilityPolygon(o, L, segments, { dir: zone.dir, angle: zone.angle }, 36);
  // Cuadrado: desde su centro; línea: desde su origen.
  const reach = zone.shape === 'square' ? L * Math.SQRT1_2 + 1 : Math.hypot(L, (zone.width * cell) / 2) + 1;
  const seen = visibilityPolygon(o, reach, segments, null, 72);
  return clipConvex(seen, base);
}

// Segmentos de las zonas opacas (humo, oscuridad): bloquean la visión.
export function polygonEdges(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) out.push({ a: pts[i], b: pts[(i + 1) % pts.length] });
  return out;
}

// Centro aproximado para poner la etiqueta.
export function zoneLabelPoint(zone, poly, tokens, drags) {
  const o = zoneOrigin(zone, tokens, drags);
  if (zone.shape === 'circle' || zone.shape === 'square') return o;
  if (!poly.length) return o;
  const c = poly.reduce((a, p) => ({ x: a.x + p.x, y: a.y + p.y }), { x: 0, y: 0 });
  return { x: c.x / poly.length, y: c.y / poly.length };
}

// Una ronda más: baja las rondas que les quedan y quita las que se acaban.
export function advanceRound(zones) {
  const kept = [];
  const ended = [];
  for (const z of zones) {
    if (z.rounds === null || z.rounds === undefined) { kept.push(z); continue; }
    const left = z.rounds - 1;
    if (left <= 0) ended.push(z); else kept.push({ ...z, rounds: left });
  }
  return { zones: kept, ended };
}
