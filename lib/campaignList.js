// Tus campañas (para el desplegable de la cabecera), recordadas en el
// navegador: se enseñan al momento y solo se vuelven a pedir si tienen más de
// media hora, o en segundo plano al abrir el desplegable. Se olvidan al cerrar
// sesión. Una por usuario (en un ordenador compartido no se mezclan).

import { api } from './client';

const TTL = 30 * 60 * 1000;
const PREFIX = 'arcanum-campaigns:';
const mem = new Map(); // usuario → { list, at }
let inflight = null;

export function cachedCampaigns(username) {
  if (mem.has(username)) return mem.get(username);
  try {
    const raw = JSON.parse(localStorage.getItem(PREFIX + username) || 'null');
    if (raw && Array.isArray(raw.list)) { mem.set(username, raw); return raw; }
  } catch { /* sin almacenamiento */ }
  return null;
}

export function rememberCampaigns(username, list) {
  if (!username || !Array.isArray(list)) return;
  const v = { list, at: Date.now() };
  mem.set(username, v);
  try { localStorage.setItem(PREFIX + username, JSON.stringify(v)); } catch { /* lleno o bloqueado */ }
}

export function forgetCampaignLists() {
  mem.clear();
  try { Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).forEach(k => localStorage.removeItem(k)); } catch { /* nada */ }
}

export const isStale = c => !c || Date.now() - c.at > TTL;

// Pide la lista (una sola petición a la vez) y la recuerda.
export function fetchCampaigns() {
  if (!inflight) {
    inflight = api('/api/me', { redirectOn401: false })
      .then(me => { rememberCampaigns(me.username, me.campaigns); return me; })
      .finally(() => { inflight = null; });
  }
  return inflight;
}
