// Versión de las imágenes de una campaña (campaigns.media_rev). Cambia cuando
// se borra o se sustituye una imagen con nombre fijo (las de la wiki), para
// que los enlaces estables (lib/mediaUrl) cambien y nadie vea la vieja.
// Solo servidor.

import { db, check } from './api';


const memo = new Map(); // campaña → { rev, until }

export async function campaignMediaRev(campaignId) {
  const hit = memo.get(campaignId);
  if (hit && hit.until > Date.now()) return hit.rev;
  // Sin la migración 021 (no existe la columna) se usa 0: las imágenes siguen viéndose.
  const { data, error } = await db().from('campaigns').select('media_rev').eq('id', campaignId).maybeSingle();
  const rev = error ? 0 : Number(data?.media_rev) || 0;
  memo.set(campaignId, { rev, until: Date.now() + 10000 });
  return rev;
}

// Solo tiene que cambiar (y no repetirse): segundos desde 2026.
export async function bumpMediaRev(campaignId) {
  const rev = Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 1000);
  check(await db().from('campaigns').update({ media_rev: rev }).eq('id', campaignId));
  memo.delete(campaignId);
}
