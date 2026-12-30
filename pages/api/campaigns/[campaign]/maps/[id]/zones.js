// Zonas del mapa de combate (hechizos, humo, fuego…). Cualquiera de la mesa
// pone las suyas; cada uno cambia y quita las suyas, el DM todas.
//   POST   { zone }            → crea una zona
//   PATCH  { id, ...cambios }  → la cambia
//   DELETE ?zone=<id>          → la quita
//   PUT (DM) { round: 'next'|'reset' } → pasa de ronda (las zonas con
//          duración bajan una ronda y se quitan al acabarse)
// Todas responden { map, tokens } como GET del mapa.

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';
import { loadTokens, mapPayload, mapVision, requireMap, visibleTokens } from '../../../../../../lib/maps';
import { advanceRound, findEffect, normalizeZone, normalizeZones } from '../../../../../../lib/zones';
import { broadcast } from '../../../../../../lib/liveServer';

const MAX_ZONES = 100;

async function customEffects(campaignId) {
  const c = check(await db().from('campaigns').select('zone_effects').eq('id', campaignId).maybeSingle());
  return c?.zone_effects || [];
}

// El efecto tiene que poder usarlo: de serie o aceptado (el DM, cualquiera).
async function effectFor(member, id) {
  const effect = findEffect(id, await customEffects(member.campaignId));
  if (!effect) throw new HttpError(400, 'Ese efecto no existe');
  if (effect.status !== 'approved' && member.role !== 'dm') throw new HttpError(403, 'Ese efecto aún no lo ha aceptado el DM');
  return effect;
}

async function save(member, map, zones, extra = {}) {
  const saved = check(await db().from('battle_maps').update({ zones, ...extra, updated_at: new Date().toISOString() })
    .eq('id', map.id).select('*').single());
  const tokens = await loadTokens(map.id);
  const vision = await mapVision(saved, tokens);
  await broadcast(member.campaignId, 'map', { mapId: map.id });
  return { map: mapPayload(saved, member, vision, tokens), tokens: visibleTokens(tokens, member, vision) };
}

const canEdit = (zone, member) => member.role === 'dm' || zone.owner === member.username;

async function checkAttach(member, map, attach) {
  if (!attach) return null;
  const tokens = await loadTokens(map.id);
  const t = tokens.find(x => x.id === attach);
  if (!t) throw new HttpError(400, 'Esa ficha no está en el mapa');
  if (member.role !== 'dm' && t.owner !== member.username) throw new HttpError(403, 'Solo puedes pegar zonas a tus fichas');
  return t.id;
}

export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const map = await requireMap(member, req.query.id);
    const zones = normalizeZones(map.zones);
    if (zones.length >= MAX_ZONES) throw new HttpError(400, `Como mucho ${MAX_ZONES} zonas por mapa`);
    const raw = req.body?.zone || {};
    const effect = await effectFor(member, raw.effect || 'zona');
    const zone = normalizeZone({
      ...raw, id: undefined, owner: member.username, effect: effect.id,
      name: raw.name || effect.name, opaque: effect.opaque, light: effect.light,
      hidden: member.role === 'dm' && raw.hidden === true,
      clip: member.role === 'dm' ? raw.clip !== false : true,
    });
    zone.attach = await checkAttach(member, map, raw.attach);
    res.status(201).json(await save(member, map, [...zones, zone]));
  },

  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const map = await requireMap(member, req.query.id);
    const zones = normalizeZones(map.zones);
    const b = req.body || {};
    const current = zones.find(z => z.id === String(b.id || ''));
    if (!current) throw new HttpError(404, 'Esa zona ya no está');
    if (!canEdit(current, member)) throw new HttpError(403, 'Solo puedes cambiar tus zonas');
    const patch = { ...b, id: current.id, owner: current.owner };
    if (b.effect !== undefined && b.effect !== current.effect) {
      const effect = await effectFor(member, b.effect);
      patch.effect = effect.id; patch.opaque = effect.opaque; patch.light = effect.light;
    } else { patch.opaque = current.opaque; patch.light = current.light; }
    if (member.role !== 'dm') { patch.hidden = current.hidden; patch.clip = current.clip; }
    if (b.attach !== undefined) patch.attach = await checkAttach(member, map, b.attach);
    const next = normalizeZone(patch, current);
    res.status(200).json(await save(member, map, zones.map(z => (z.id === current.id ? next : z))));
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const map = await requireMap(member, req.query.id);
    const zones = normalizeZones(map.zones);
    const current = zones.find(z => z.id === String(req.query.zone || ''));
    if (!current) throw new HttpError(404, 'Esa zona ya no está');
    if (!canEdit(current, member)) throw new HttpError(403, 'Solo puedes quitar tus zonas');
    res.status(200).json(await save(member, map, zones.filter(z => z.id !== current.id)));
  },

  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const map = await requireMap(member, req.query.id);
    const zones = normalizeZones(map.zones);
    const action = req.body?.round;
    if (action === 'reset') return res.status(200).json(await save(member, map, zones, { round: 1 }));
    if (action !== 'next') throw new HttpError(400, 'Operación desconocida');
    const { zones: kept, ended } = advanceRound(zones);
    const out = await save(member, map, kept, { round: (map.round || 1) + 1 });
    res.status(200).json({ ...out, ended: ended.map(z => z.name || 'Zona') });
  },
});
