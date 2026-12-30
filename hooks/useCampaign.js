// Carga la campaña activa (datos, tu rol, miembros y páginas visibles).
// Guarda el resultado en memoria para que navegar entre páginas de la wiki
// sea instantáneo; al montar se vuelve a pedir en segundo plano.

import { useCallback, useEffect, useState } from 'react';
import { api, getViewAs } from '../lib/client';

const cache = new Map(); // campaignId → { info, pages }

// También en la pestaña (sessionStorage): al recargar, la campaña se pinta al
// momento con lo último que se vio y se actualiza en segundo plano.
const STORE = id => `arcanum-ctx:${id}:${getViewAs(id) || ''}`;
function readStored(id) {
  try { return JSON.parse(sessionStorage.getItem(STORE(id)) || 'null'); } catch { return null; }
}
function writeStored(id, value) {
  try { sessionStorage.setItem(STORE(id), JSON.stringify(value)); } catch { /* lleno: da igual */ }
}
const listeners = new Map(); // campaignId → Set<fn>

function emit(campaignId) {
  for (const fn of listeners.get(campaignId) || []) fn();
}

async function fetchInfo(campaignId) {
  return api(`/api/campaigns/${encodeURIComponent(campaignId)}`);
}

async function fetchPages(campaignId) {
  const { pages } = await api(`/api/campaigns/${encodeURIComponent(campaignId)}/pages`);
  return pages;
}

// Vuelve a pedir datos tras un cambio (página guardada, miembro añadido…).
export async function refreshCampaign(campaignId, { info = true, pages = true } = {}) {
  const current = cache.get(campaignId) || {};
  const [newInfo, newPages] = await Promise.all([
    info ? fetchInfo(campaignId) : current.info,
    pages ? fetchPages(campaignId) : current.pages,
  ]);
  cache.set(campaignId, { info: newInfo, pages: newPages });
  writeStored(campaignId, { info: newInfo, pages: newPages });
  emit(campaignId);
}

export function forgetCampaign(campaignId) {
  cache.delete(campaignId);
  try { sessionStorage.removeItem(STORE(campaignId)); } catch { /* nada */ }
}

export function useCampaign(campaignId) {
  const [, force] = useState(0);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!campaignId) return undefined;
    const fn = () => force(n => n + 1);
    if (!listeners.has(campaignId)) listeners.set(campaignId, new Set());
    listeners.get(campaignId).add(fn);

    setError(null);
    refreshCampaign(campaignId).catch(err => setError(err));

    return () => listeners.get(campaignId)?.delete(fn);
  }, [campaignId]);

  if (campaignId && !cache.has(campaignId) && typeof window !== 'undefined') {
    const stored = readStored(campaignId);
    if (stored?.info && stored?.pages) cache.set(campaignId, stored);
  }
  const data = campaignId ? cache.get(campaignId) : null;
  const reload = useCallback(opts => refreshCampaign(campaignId, opts), [campaignId]);

  if (data?.info && data?.pages) {
    return {
      status: 'ready',
      campaign: data.info.campaign,
      me: data.info.me,
      members: data.info.members,
      pages: data.pages,
      isDM: data.info.me.role === 'dm',
      // Vista de jugador: el DM está mirando como { username } (null = cualquiera).
      viewAs: data.info.me.viewAs || null,
      reload,
    };
  }
  if (error) return { status: 'error', error, reload };
  return { status: 'loading', reload };
}
