// Compañeros (familiares, mascotas, monturas…): permisos, validación y lo que
// se manda al navegador. Solo servidor.

import { HttpError, db, check } from './api';
import { imageVersion } from './media';
import { companionTemplate, hpField } from './companionTemplates';
import { sanitizeDataPatch } from './sheetTemplates';
import { broadcast } from './liveServer';

export const COMPANION_COLUMNS = 'id, campaign, sheet_id, name, kind, data, conditions, image_url, position, created_at, updated_at';
export const MAX_PER_SHEET = 12;

// Sin la migración 022 (no existen las columnas) se usa la del sistema.
export async function loadCompanionTemplate(campaignId) {
  let r = await db().from('campaigns').select('sheet_preset, sheet_template, companion_preset, companion_template').eq('id', campaignId).single();
  if (r.error) r = await db().from('campaigns').select('sheet_preset, sheet_template').eq('id', campaignId).single();
  return companionTemplate(check(r));
}

export function companionImageUrl(campaignId, c, w = 320) {
  return c.image_url ? `/api/campaigns/${encodeURIComponent(campaignId)}/companions/${c.id}/image?v=${imageVersion(c.image_url)}${w ? `&w=${w}` : ''}` : null;
}

export function companionPayload(c, owner) {
  return {
    id: c.id, sheetId: c.sheet_id, owner, name: c.name, kind: c.kind || '',
    data: c.data || {}, conditions: Array.isArray(c.conditions) ? c.conditions : [],
    imageUrl: companionImageUrl(c.campaign, c, 640), position: c.position,
    updatedAt: c.updated_at,
  };
}

// Compañero que el miembro puede editar: el de una ficha suya, o cualquiera si es DM.
// → { companion, owner }
export async function requireCompanion(member, cid, { edit = true } = {}) {
  if (typeof cid !== 'string' || !/^[0-9a-f-]{36}$/i.test(cid)) throw new HttpError(404, 'Compañero no encontrado');
  const c = check(await db().from('companions').select(COMPANION_COLUMNS).eq('id', cid).eq('campaign', member.campaignId).maybeSingle());
  if (!c) throw new HttpError(404, 'Compañero no encontrado');
  const sheet = check(await db().from('character_sheets').select('username').eq('id', c.sheet_id).maybeSingle());
  const owner = sheet?.username || null;
  if (edit && member.role !== 'dm' && owner !== member.username) throw new HttpError(404, 'Compañero no encontrado');
  return { companion: c, owner };
}

export function cleanName(v) {
  const name = String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim();
  if (!name) throw new HttpError(400, 'Ponle un nombre');
  if (name.length > 80) throw new HttpError(400, 'El nombre es demasiado largo (máx. 80)');
  return name;
}
export const cleanKind = v => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40);
export function cleanConditions(v) {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map(x => String(x ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
}

// Cambios en los datos: solo campos de la plantilla de compañero. El dueño y
// el DM pueden todo (los «solo DM» siguen siendo del DM).
export function sanitizeCompanionData(template, patch, isDM) {
  return sanitizeDataPatch(template, patch, { isDM });
}

// Si está en algún mapa, que quien lo mire recargue sus fichas.
export async function announceCompanion(campaignId, companionId, extra = {}) {
  const tokens = check(await db().from('map_tokens').select('id, map_id').eq('companion_id', companionId));
  if (extra.label !== undefined && tokens.length) {
    check(await db().from('map_tokens').update({ label: extra.label }).eq('companion_id', companionId));
  }
  for (const mapId of [...new Set(tokens.map(t => t.map_id))]) await broadcast(campaignId, 'tokens', { mapId });
}

// Para las fichas del mapa: { companionId → { name, kind, conditions, hp, image } }.
export async function companionInfo(campaignId, ids) {
  if (!ids.length) return new Map();
  const [rows, template] = await Promise.all([
    db().from('companions').select('id, campaign, name, kind, data, conditions, image_url').in('id', ids),
    loadCompanionTemplate(campaignId),
  ]);
  const hp = hpField(template);
  return new Map(check(rows).map(c => {
    const v = hp ? c.data?.[hp.id] : null;
    return [c.id, {
      name: c.name, kind: c.kind || '', conditions: Array.isArray(c.conditions) ? c.conditions : [],
      hp: hp && v ? { field: hp.id, label: hp.label, current: Number(v.current) || 0, max: Number(v.max) || 0 } : hp ? { field: hp.id, label: hp.label, current: 0, max: 0 } : null,
      image: companionImageUrl(campaignId, c),
    }];
  }));
}
