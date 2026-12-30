// Enlaces estables a las imágenes del almacén. Solo servidor.
//
// Antes cada imagen se servía redirigiendo a un enlace firmado de Supabase,
// que cambiaba cada poco (cada servidor de Vercel firmaba el suyo): el
// navegador lo veía como una imagen nueva y la volvía a descargar del almacén,
// gastando la transferencia mensual de Supabase (5 GB en el plan gratis).
//
// Ahora el enlace es /api/m/<ruta>?p=<periodo>&v=<versión>&t=<firma>:
//   · es el mismo para todos durante un periodo de 30 días, así que el
//     navegador la guarda y la CDN de Vercel la sirve sin volver a Supabase;
//   · la firma (HMAC con SESSION_SECRET) hace que solo funcione con enlaces que
//     ha dado el servidor a quien podía verla, como los enlaces firmados;
//   · caduca: se aceptan el periodo actual y el anterior;
//   · `v` cambia cuando una imagen con el mismo nombre se sustituye o se borra
//     (campaigns.media_rev), para no ver la vieja.
//   · w (opcional): ancho máximo (miniaturas para cuadrículas y tarjetas).

import { createHmac, timingSafeEqual } from 'node:crypto';

const PERIOD_MS = 30 * 86400000;
export const WIDTHS = [320, 640, 960, 1600];

const period = (now = Date.now()) => Math.floor(now / PERIOD_MS);
const sign = (path, p, v) => createHmac('sha256', process.env.SESSION_SECRET || 'dev').update(`${path}\n${p}\n${v}`).digest('base64url').slice(0, 22);

export const snapWidth = w => {
  const n = Number(w);
  if (!Number.isFinite(n) || n <= 0) return null;
  return WIDTHS.find(x => x >= n) || null; // más que el mayor: la original
};

export function mediaUrl(path, { rev = 0, w = null } = {}) {
  if (!path) return null;
  const p = period();
  const v = Number(rev) || 0;
  const enc = path.split('/').map(encodeURIComponent).join('/');
  const width = snapWidth(w);
  return `/api/m/${enc}?p=${p}&v=${v}&t=${sign(path, p, v)}${width ? `&w=${width}` : ''}`;
}

export function verifyMedia(path, q) {
  const p = Number(q.p), v = Number(q.v) || 0;
  const now = period();
  if (!Number.isInteger(p) || p > now || p < now - 1) return false;
  const good = Buffer.from(sign(path, p, v));
  const got = Buffer.from(String(q.t || ''));
  return good.length === got.length && timingSafeEqual(good, got);
}
