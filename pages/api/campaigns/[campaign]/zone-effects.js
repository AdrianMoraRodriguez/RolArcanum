// Efectos de las zonas (su aspecto: fuego, humo, un hechizo propio…).
//   GET                    → { effects } (de serie + los de la campaña que puedes ver)
//   POST { effect }        → crea uno; si lo crea un jugador queda pendiente del DM
//   PATCH { id, ...cambios, status? } → el DM cambia cualquiera y lo acepta
//          (status: 'approved'); un jugador solo los suyos pendientes
//   DELETE ?id=<id>        → el DM (también para rechazar) o quien lo creó

import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { BUILTIN_EFFECTS, effectsFor, normalizeEffect, normalizeEffects } from '../../../../lib/zones';
import { broadcast } from '../../../../lib/liveServer';
import { notify } from '../../../../lib/notify';

const MAX = 200;

async function load(campaignId) {
  const c = check(await db().from('campaigns').select('zone_effects').eq('id', campaignId).maybeSingle());
  if (!c) throw new HttpError(404, 'Campaña no encontrada');
  return normalizeEffects(c.zone_effects);
}
async function store(member, list) {
  check(await db().from('campaigns').update({ zone_effects: list }).eq('id', member.campaignId));
  await broadcast(member.campaignId, 'effects', {});
}
async function dms(campaignId) {
  return check(await db().from('campaign_members').select('username').eq('campaign_id', campaignId).eq('role', 'dm')).map(r => r.username);
}
const combatLink = campaignId => `/c/${encodeURIComponent(campaignId)}/combate`;

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    res.status(200).json({ effects: effectsFor(await load(member.campaignId), member) });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const list = await load(member.campaignId);
    if (list.length >= MAX) throw new HttpError(400, `Como mucho ${MAX} efectos`);
    const isDM = member.role === 'dm';
    const effect = normalizeEffect({ ...(req.body?.effect || {}), id: undefined, owner: member.username, status: isDM ? 'approved' : 'pending' });
    if (!effect) throw new HttpError(400, 'Ponle un nombre al efecto');
    await store(member, [...list, effect]);
    if (!isDM) {
      await notify({
        usernames: await dms(member.campaignId), campaignId: member.campaignId, kind: 'effect',
        title: `${member.username} propone un efecto: ${effect.emoji ? `${effect.emoji} ` : ''}${effect.name}`,
        body: 'Acéptalo o recházalo en el combate (Zonas → Efectos).', link: combatLink(member.campaignId), ref: `effect:${effect.id}`,
      });
    }
    res.status(201).json({ effect, effects: effectsFor([...list, effect], member) });
  },

  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const list = await load(member.campaignId);
    const b = req.body || {};
    const current = list.find(e => e.id === String(b.id || ''));
    if (!current) throw new HttpError(BUILTIN_EFFECTS.some(e => e.id === b.id) ? 400 : 404, 'Los efectos de serie no se pueden cambiar');
    const isDM = member.role === 'dm';
    if (!isDM && (current.owner !== member.username || current.status !== 'pending')) throw new HttpError(403, 'Solo puedes cambiar tus efectos pendientes');
    const next = normalizeEffect({ ...current, ...b, id: current.id, owner: current.owner, status: isDM ? (b.status === 'approved' ? 'approved' : current.status) : 'pending' });
    if (!next) throw new HttpError(400, 'Ponle un nombre al efecto');
    await store(member, list.map(e => (e.id === current.id ? next : e)));
    if (isDM && current.status === 'pending' && next.status === 'approved' && current.owner && current.owner !== member.username) {
      await notify({
        usernames: [current.owner], campaignId: member.campaignId, kind: 'effect',
        title: `El DM ha aceptado tu efecto ${next.emoji ? `${next.emoji} ` : ''}${next.name}`, body: 'Ya puedes usarlo en las zonas del combate.',
        link: combatLink(member.campaignId), ref: `effect:${next.id}`,
      });
    }
    res.status(200).json({ effect: next, effects: effectsFor(list.map(e => (e.id === current.id ? next : e)), member) });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const list = await load(member.campaignId);
    const current = list.find(e => e.id === String(req.query.id || ''));
    if (!current) throw new HttpError(404, 'Ese efecto ya no está');
    const isDM = member.role === 'dm';
    if (!isDM && current.owner !== member.username) throw new HttpError(403, 'Solo puedes quitar tus efectos');
    const rest = list.filter(e => e.id !== current.id);
    await store(member, rest);
    if (isDM && current.status === 'pending' && current.owner && current.owner !== member.username) {
      await notify({
        usernames: [current.owner], campaignId: member.campaignId, kind: 'effect',
        title: `El DM no ha aceptado tu efecto ${current.name}`, body: 'Puedes proponer otro desde el combate.', link: combatLink(member.campaignId), ref: `effect:${current.id}`,
      });
    }
    res.status(200).json({ effects: effectsFor(rest, member) });
  },
});
