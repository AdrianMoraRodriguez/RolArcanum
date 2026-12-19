// Pantalla de inicio de la campaña: una columna de bloques que el DM añade,
// ordena, configura y decide quién ve. Isomorfo (navegador y servidor), salvo
// lo marcado como solo servidor.

import { contentForRole } from './wiki';

// Tipos de bloque. `once`: no tiene sentido repetirlo.
export const BLOCK_TYPES = {
  hero:      { label: 'Portada', icon: '🏰', help: 'Imagen grande de cabecera con título y lema' },
  heading:   { label: 'Título de sección', icon: '🔖', help: 'Un encabezado para separar partes del inicio' },
  text:      { label: 'Texto', icon: '📝', help: 'Bienvenida, reglas de la casa… en markdown, con [[enlaces]] y partes solo para el DM' },
  sessions:  { label: 'Próxima sesión', icon: '📅', help: 'La próxima sesión, la votación de fechas y el resumen de la última', once: true },
  indexes:   { label: 'Páginas índice', icon: '🗂️', help: 'Las tarjetas de las páginas índice de la wiki' },
  featured:  { label: 'Páginas destacadas', icon: '⭐', help: 'Las páginas que elijas, como tarjetas con su imagen' },
  party:     { label: 'La party', icon: '🛡️', help: 'Los personajes de los jugadores, con enlace a su perfil' },
  recent:    { label: 'Últimos cambios', icon: '🕯️', help: 'Las páginas creadas o actualizadas hace poco' },
  world:     { label: 'Mapa del mundo', icon: '🗺️', help: 'Vista previa de un mapa del mundo, con enlace' },
  quote:     { label: 'Cita aleatoria', icon: '💬', help: 'Una frase de tu lista, distinta cada vez que se entra' },
  links:     { label: 'Enlaces rápidos', icon: '🔗', help: 'Botones a páginas, secciones de Arcanum o webs externas' },
  image:     { label: 'Imagen', icon: '🖼️', help: 'Una imagen con pie de foto' },
  countdown: { label: 'Cuenta atrás', icon: '⏳', help: 'Días que faltan para una fecha (final de arco, aniversario…)' },
  allPages:  { label: 'Todas las páginas', icon: '📚', help: 'La lista completa de páginas de la wiki' },
};

export const MAX_BLOCKS = 40;

// El inicio de siempre, para las campañas que no lo han tocado.
export const DEFAULT_BLOCKS = [
  { id: 'sesiones', type: 'sessions', visibility: 'all', allowedUsers: [] },
  { id: 'indices', type: 'indexes', visibility: 'all', allowedUsers: [] },
  { id: 'todas', type: 'allPages', visibility: 'all', allowedUsers: [] },
];

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const int = (v, min, max, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);

export const newBlockId = () => `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// Enlace permitido: una ruta de Arcanum («/c/…») o una web https.
export function safeHref(v) {
  const s = str(v, 500);
  if (/^https:\/\/[^\s]+$/i.test(s)) return s;
  if (/^\/[^\s/][^\s]*$/.test(s) || s === '/') return s;
  return '';
}

// Imagen de un bloque: archivo propio de la campaña (subido) o enlace https.
function blockImage(v, campaignId) {
  const s = str(v, 2000);
  if (/^https:\/\//i.test(s)) return s;
  if (campaignId && s.startsWith(`${campaignId}/home/`) && !s.includes('..')) return s;
  return '';
}

// Valores por defecto al añadir un bloque nuevo.
export function newBlock(type) {
  const base = { id: newBlockId(), type, visibility: 'all', allowedUsers: [] };
  switch (type) {
    case 'hero': return { ...base, title: '', subtitle: '', image: '', height: 'm', align: 'center', dim: 45 };
    case 'heading': return { ...base, title: 'Nueva sección' };
    case 'text': return { ...base, title: '', content: '' };
    case 'featured': return { ...base, title: 'Destacado', slugs: [] };
    case 'party': return { ...base, title: 'La party', showDM: false };
    case 'recent': return { ...base, title: 'Últimos cambios', count: 6 };
    case 'world': return { ...base, title: '', mapId: '' };
    case 'quote': return { ...base, quotes: [{ text: '', by: '' }] };
    case 'links': return { ...base, title: '', items: [{ label: '', href: '', emoji: '' }] };
    case 'image': return { ...base, image: '', caption: '', href: '' };
    case 'countdown': return { ...base, title: '', date: '', done: '¡Ha llegado el día!' };
    default: return base;
  }
}

// Limpia un bloque que viene del navegador. null si no vale.
export function normalizeBlock(raw, campaignId) {
  if (!raw || typeof raw !== 'object' || !BLOCK_TYPES[raw.type]) return null;
  const id = /^[a-z0-9_-]{1,40}$/i.test(String(raw.id || '')) ? String(raw.id) : newBlockId();
  const b = {
    id,
    type: raw.type,
    visibility: oneOf(raw.visibility, ['all', 'dm', 'players'], 'all'),
    allowedUsers: Array.isArray(raw.allowedUsers) ? [...new Set(raw.allowedUsers.map(u => str(u, 40)).filter(Boolean))].slice(0, 50) : [],
  };
  const title = str(raw.title, 160);
  switch (raw.type) {
    case 'hero':
      return { ...b, title, subtitle: str(raw.subtitle, 400), image: blockImage(raw.image, campaignId),
        height: oneOf(raw.height, ['s', 'm', 'l'], 'm'), align: oneOf(raw.align, ['left', 'center'], 'center'), dim: int(raw.dim, 0, 90, 45) };
    case 'heading':
      return { ...b, title: title || 'Sección' };
    case 'text':
      return { ...b, title, content: typeof raw.content === 'string' ? raw.content.slice(0, 30000) : '' };
    case 'featured':
      return { ...b, title, slugs: Array.isArray(raw.slugs) ? [...new Set(raw.slugs.map(s => str(s, 300)).filter(Boolean))].slice(0, 24) : [] };
    case 'party':
      return { ...b, title, showDM: raw.showDM === true };
    case 'recent':
      return { ...b, title, count: int(raw.count, 3, 20, 6) };
    case 'world':
      return { ...b, title, mapId: str(raw.mapId, 60) };
    case 'quote':
      return { ...b, title, quotes: (Array.isArray(raw.quotes) ? raw.quotes : []).slice(0, 100)
        .map(q => ({ text: str(q?.text, 600), by: str(q?.by, 120) })).filter(q => q.text) };
    case 'links':
      return { ...b, title, items: (Array.isArray(raw.items) ? raw.items : []).slice(0, 24)
        .map(it => ({ label: str(it?.label, 60), href: safeHref(it?.href), emoji: str(it?.emoji, 8) })).filter(it => it.label && it.href) };
    case 'image':
      return { ...b, title, image: blockImage(raw.image, campaignId), caption: str(raw.caption, 400), href: safeHref(raw.href) };
    case 'countdown': {
      const date = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(String(raw.date || '')) ? String(raw.date) : '';
      return { ...b, title, date, done: str(raw.done, 160) };
    }
    default:
      return { ...b, title };
  }
}

export function normalizeHome(raw, campaignId) {
  const list = Array.isArray(raw?.blocks) ? raw.blocks : null;
  if (!list) return null;
  const seen = new Set();
  const blocks = [];
  for (const r of list.slice(0, MAX_BLOCKS)) {
    const b = normalizeBlock(r, campaignId);
    if (!b) continue;
    if (BLOCK_TYPES[b.type].once && blocks.some(x => x.type === b.type)) continue;
    if (seen.has(b.id)) b.id = newBlockId();
    seen.add(b.id);
    blocks.push(b);
  }
  return { blocks };
}

export function canSeeBlock(block, member) {
  if (member.role === 'dm') return true;
  if (block.visibility === 'all') return true;
  if (block.visibility === 'players') return (block.allowedUsers || []).includes(member.username);
  return false;
}

// Imágenes guardadas en el bucket que usa el inicio (para borrar las sobrantes).
export function homeImagePaths(home) {
  return (home?.blocks || []).map(b => b.image).filter(p => p && !/^https?:/i.test(p));
}

// Lo que recibe cada uno: el DM, todo; un jugador, solo sus bloques, sin la
// lista de quién los ve y sin las partes «solo DM» de los textos. Las imágenes
// van por /home-image, que vuelve a comprobar que puede ver el bloque.
export function homePayload(home, member, campaignId) {
  const custom = Boolean(home?.blocks);
  const blocks = (home?.blocks || DEFAULT_BLOCKS)
    .filter(b => canSeeBlock(b, member))
    .map(b => {
      const out = { ...b };
      if (member.role !== 'dm') delete out.allowedUsers;
      if (b.type === 'text') out.content = contentForRole(b.content, member.role);
      if (b.image) {
        out.imageUrl = `/api/campaigns/${encodeURIComponent(campaignId)}/home-image?b=${encodeURIComponent(b.id)}&v=${encodeURIComponent(b.image.split('/').pop().slice(-40))}`;
        if (member.role !== 'dm') delete out.image;
      }
      return out;
    });
  return { custom, blocks };
}
