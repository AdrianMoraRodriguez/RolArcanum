// Todas las páginas de una campaña con su contenido, recordadas en el
// servidor mientras no cambie ninguna. La lista de páginas, el grafo, la
// búsqueda y el permiso de las imágenes las necesitan; antes cada petición las
// volvía a leer enteras de Supabase (y eso gasta su transferencia mensual).
// Saber si han cambiado cuesta dos consultas diminutas. Solo servidor.

import { db, check } from './api';
import { PAGE_META_COLUMNS } from './pages';

const cache = new Map(); // campaña → { stamp, rows, at }
const MAX_CAMPAIGNS = 20;

// Huella barata: campaigns.pages_rev, que un disparador sube con cualquier
// cambio en sus páginas (migración 021). Sin esa columna, cuántas hay y la
// última modificación.
export async function pagesStamp(campaignId) {
  const rev = await db().from('campaigns').select('pages_rev').eq('id', campaignId).maybeSingle();
  if (!rev.error && rev.data && rev.data.pages_rev !== undefined) return `r${rev.data.pages_rev}`;
  const [last, total] = await Promise.all([
    db().from('pages').select('updated_at').eq('campaign_id', campaignId).order('updated_at', { ascending: false }).limit(1),
    db().from('pages').select('id', { count: 'exact', head: true }).eq('campaign_id', campaignId),
  ]);
  if (last.error || total.error) return null;
  return `${total.count}|${last.data?.[0]?.updated_at || ''}`;
}

// → filas de `pages` (PAGE_META_COLUMNS + content), ordenadas por slug.
// No las modifiques: se comparten entre peticiones.
export async function allPages(campaignId, stamp = undefined) {
  const s = stamp === undefined ? await pagesStamp(campaignId) : stamp;
  const hit = cache.get(campaignId);
  if (s && hit && hit.stamp === s) return hit.rows;
  const rows = check(await db().from('pages').select(`${PAGE_META_COLUMNS}, content`).eq('campaign_id', campaignId).order('slug', { ascending: true }));
  if (s) {
    if (cache.size >= MAX_CAMPAIGNS && !cache.has(campaignId)) cache.delete(cache.keys().next().value);
    cache.set(campaignId, { stamp: s, rows, at: Date.now() });
  }
  return rows;
}
