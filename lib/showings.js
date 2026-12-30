// «Enseñar ahora»: utilidades compartidas. Solo servidor.

import { db, check } from './api';

// Con duración, se ve en directo: solo durante esos segundos desde que el DM
// lo enseña (más un margen por lo que tarda en llegar). Quien no estaba
// mirando ya no puede abrirlo después desde el aviso. Si lo cierra antes,
// se acabó para él.
export const LIVE_GRACE_SECONDS = 3;

// Momento (ms) a partir del cual este jugador ya no puede verlo, o null si
// no caduca (sin duración).
export function deadlineFor(row, view) {
  if (!row.duration_seconds) return null;
  const live = new Date(row.created_at).getTime() + (row.duration_seconds + LIVE_GRACE_SECONDS) * 1000;
  if (view?.closed_at) return Math.min(live, new Date(view.closed_at).getTime());
  return live;
}

export function isExpired(row, nowMs = Date.now(), view = null) {
  const end = deadlineFor(row, view);
  return end !== null && nowMs > end;
}

// Lo que ha abierto (y cerrado) este jugador de esas cosas enseñadas.
export async function loadViews(ids, username) {
  if (!ids.length) return new Map();
  const rows = check(await db().from('showing_views').select('showing_id, opened_at, closed_at').eq('username', username).in('showing_id', ids));
  return new Map(rows.map(r => [r.showing_id, r]));
}
