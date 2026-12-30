// Buzón de sugerencias: utilidades de servidor.

import { db, check } from './api';

export async function isDev(username) {
  const row = check(await db().from('users').select('is_dev').eq('username', username).maybeSingle());
  return Boolean(row?.is_dev);
}

export async function devUsernames() {
  return check(await db().from('users').select('username').eq('is_dev', true)).map(r => r.username);
}

export const KINDS = { idea: '💡 Idea', bug: '🐞 Fallo', otro: '💬 Otra cosa' };
export const STATUSES = { nueva: 'Nueva', vista: 'Vista', planeada: 'Planeada', hecha: 'Hecha', descartada: 'Descartada' };
