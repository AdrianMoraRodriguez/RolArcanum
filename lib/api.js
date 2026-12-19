// Utilidades para API routes: errores HTTP, métodos permitidos y
// comprobación de usuario, miembro y DM de una campaña.
// Solo para el servidor.

import { createHash } from 'node:crypto';
import { getSupabaseAdmin } from './supabaseAdmin';
import { getSession } from './session';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Envuelve un handler por métodos:
//   export default apiHandler({ GET: async (req, res) => {...}, POST: ... })
// Cualquier HttpError lanzado se convierte en su respuesta; el resto en 500.
//
// Las respuestas JSON de un GET llevan una huella (ETag): el navegador la
// guarda y la próxima vez pregunta «¿ha cambiado?»; si no, se responde 304 sin
// volver a mandar los datos. Siempre se pregunta al servidor (no-cache), así
// que nunca se ve nada viejo, solo se ahorra la descarga.
export const etagOf = text => `W/"${createHash('sha1').update(text).digest('base64url').slice(0, 27)}"`;

export function sendCachedJson(req, res, data, status = 200) {
  const text = JSON.stringify(data);
  const tag = etagOf(text);
  res.setHeader('ETag', tag);
  const cc = res.getHeader('Cache-Control');
  if (!cc || /no-store/.test(String(cc))) res.setHeader('Cache-Control', 'private, no-cache');
  if (status === 200 && req.headers['if-none-match'] === tag) return res.status(304).end();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  // res.end y no res.send: send pondría su propia huella encima de esta.
  res.statusCode = status;
  return res.end(text);
}

export function apiHandler(methods) {
  return async function handler(req, res) {
    const fn = methods[req.method];
    if (!fn) {
      res.setHeader('Allow', Object.keys(methods).join(', '));
      return res.status(405).json({ message: 'Método no permitido' });
    }
    if (req.method === 'GET') {
      const json = res.json.bind(res);
      res.json = data => (res.statusCode === 200 ? sendCachedJson(req, res, data) : json(data));
    }
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof HttpError) {
        return res.status(err.status).json({ message: err.message });
      }
      console.error(`[${req.method} ${req.url}]`, err);
      return res.status(500).json({ message: 'Error del servidor' });
    }
  };
}

// Lanza 500 si una consulta de Supabase falló; si no, devuelve sus datos.
export function check({ data, error }) {
  if (error) throw error;
  return data;
}

export function db() {
  return getSupabaseAdmin();
}

// Recuerdo breve (por instancia del servidor) de quién está activo y de qué
// rol tiene en cada campaña: cada petición se ahorra una o dos consultas. Un
// cambio (desactivar a alguien, echarle de una campaña…) tarda como mucho
// unos segundos en notarse en otras instancias; en esta, al momento.
const AUTH_TTL_MS = 10_000;
const authCache = new Map();
const cached = key => {
  const hit = authCache.get(key);
  if (hit && Date.now() - hit.at < AUTH_TTL_MS) return hit;
  authCache.delete(key);
  return null;
};
const remember = (key, value) => {
  if (authCache.size > 2000) authCache.clear();
  authCache.set(key, { value, at: Date.now() });
  return value;
};
// Para olvidar lo recordado tras un cambio de cuenta o de miembros.
export function forgetAuth(username) {
  if (!username) { authCache.clear(); return; }
  for (const k of authCache.keys()) if (k.endsWith(`\u0000${username}`)) authCache.delete(k);
}

// Usuario con sesión válida y activo. Lanza 401 si no.
export async function requireUser(req) {
  const session = await getSession(req);
  if (!session) throw new HttpError(401, 'No has iniciado sesión');

  const key = `user\u0000${session.username}`;
  let user = cached(key)?.value;
  if (user === undefined) {
    user = remember(key, check(
      await db().from('users').select('username, is_active').eq('username', session.username).maybeSingle()
    ) || null);
  }
  if (!user || !user.is_active) throw new HttpError(401, 'No has iniciado sesión');
  return { username: user.username };
}

// Miembro de la campaña. Responde 404 (no 403) a quien no es miembro, para no
// revelar qué campañas existen. Con { dm: true } exige ser DM (403 si no).
export async function requireMember(req, campaignId, { dm = false } = {}) {
  const user = await requireUser(req);
  if (typeof campaignId !== 'string' || !campaignId) {
    throw new HttpError(404, 'Campaña no encontrada');
  }

  const key = `member\u0000${campaignId}\u0000${user.username}`;
  let member = cached(key)?.value;
  if (member === undefined) {
    member = remember(key, check(
      await db()
        .from('campaign_members')
        .select('role')
        .eq('campaign_id', campaignId)
        .eq('username', user.username)
        .maybeSingle()
    ) || null);
  }
  if (!member) throw new HttpError(404, 'Campaña no encontrada');

  // Vista de jugador: el DM consulta (solo lectura) como si fuera un jugador.
  if (member.role === 'dm') {
    const viewAs = await viewAsTarget(req, campaignId);
    if (viewAs) {
      if (dm) throw new HttpError(403, 'Solo el DM de la campaña puede hacer esto');
      return { username: viewAs, role: 'player', campaignId, viewAs: true, realUsername: user.username };
    }
  }

  if (dm && member.role !== 'dm') {
    throw new HttpError(403, 'Solo el DM de la campaña puede hacer esto');
  }
  return { username: user.username, role: member.role, campaignId };
}

// «Cualquier jugador»: no figura en ninguna lista de acceso (los nombres de
// usuario no pueden llevar paréntesis), así que solo ve lo que es para todos.
export const ANY_PLAYER = '(jugador)';
// Lo personal de cada uno no se ve nunca a través de la vista de jugador.
const VIEW_AS_EXCLUDED = /^\/api\/campaigns\/[^/?]+\/(messages|notes|favorites|backup|invites|page-conflict)(\/|\?|$)/;

async function viewAsTarget(req, campaignId) {
  const raw = req.headers?.['x-view-as'];
  if (!raw || !['GET', 'HEAD'].includes(req.method)) return null;
  if (VIEW_AS_EXCLUDED.test(req.url || '')) return null;
  let target = '';
  try { target = decodeURIComponent(String(raw)); } catch { return null; }
  if (target === '*') return ANY_PLAYER;
  const row = check(
    await db().from('campaign_members').select('role').eq('campaign_id', campaignId).eq('username', target).maybeSingle()
  );
  if (!row || row.role !== 'player') throw new HttpError(400, 'Ese jugador no está en la campaña');
  return target;
}

// ─── Validación de entrada ──────────────────────────────────────────────────

export function requireString(value, field, { min = 1, max = 10000 } = {}) {
  if (typeof value !== 'string') throw new HttpError(400, `Falta ${field}`);
  const trimmed = value.trim();
  if (trimmed.length < min) throw new HttpError(400, `Falta ${field}`);
  if (trimmed.length > max) throw new HttpError(400, `${field} es demasiado largo (máximo ${max})`);
  return trimmed;
}

export function optionalBoolean(value, fallback = false) {
  return typeof value === 'boolean' ? value : fallback;
}

// Nombres de usuario: letras (con tildes), números, punto, guion y guion bajo.
const USERNAME_RE = /^[\p{L}\p{N}._-]{2,24}$/u;

export function validateUsername(value) {
  const username = requireString(value, 'el nombre de usuario', { max: 24 });
  if (!USERNAME_RE.test(username)) {
    throw new HttpError(
      400,
      'El nombre de usuario debe tener entre 2 y 24 caracteres: letras, números, punto, guion o guion bajo'
    );
  }
  return username;
}

export function validatePassword(value) {
  if (typeof value !== 'string' || value.length < 8) {
    throw new HttpError(400, 'La contraseña debe tener al menos 8 caracteres');
  }
  if (value.length > 200) throw new HttpError(400, 'La contraseña es demasiado larga');
  return value;
}

// Escapa % _ \ para usar un texto literal en un filtro ilike.
export function escapeLike(value) {
  return value.replace(/[\\%_]/g, ch => `\\${ch}`);
}

// Busca un usuario sin distinguir mayúsculas. Devuelve la fila o null.
export async function findUserByName(username, columns = 'username, is_active') {
  return check(
    await db().from('users').select(columns).ilike('username', escapeLike(username)).maybeSingle()
  );
}

// Lee el cuerpo crudo de la petición (para subir archivos con bodyParser: false).
export async function readRawBody(req, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new HttpError(413, `El archivo supera el máximo de ${Math.round(maxBytes / 1024 / 1024)} MB`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
