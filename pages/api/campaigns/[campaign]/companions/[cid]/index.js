// Un compañero (su dueño y el DM).
//   GET
//   PATCH { name?, kind?, data?, conditions? }  · data: solo campos de la plantilla
//   DELETE (sale también de los mapas)

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';
import { removeImage } from '../../../../../../lib/media';
import {
  COMPANION_COLUMNS, announceCompanion, cleanConditions, cleanKind, cleanName, companionPayload,
  loadCompanionTemplate, requireCompanion, sanitizeCompanionData,
} from '../../../../../../lib/companions';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const { companion, owner } = await requireCompanion(member, req.query.cid);
    res.status(200).json({ companion: companionPayload(companion, owner) });
  },

  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const { companion, owner } = await requireCompanion(member, req.query.cid);
    const b = req.body || {};
    const patch = {};
    if (b.name !== undefined) patch.name = cleanName(b.name);
    if (b.kind !== undefined) patch.kind = cleanKind(b.kind);
    if (b.conditions !== undefined) patch.conditions = cleanConditions(b.conditions);
    if (b.data !== undefined) {
      const template = await loadCompanionTemplate(member.campaignId);
      const changes = sanitizeCompanionData(template, b.data, member.role === 'dm');
      if (Object.keys(changes).length) patch.data = { ...(companion.data || {}), ...changes };
    }
    if (!Object.keys(patch).length) throw new HttpError(400, 'Nada que cambiar');
    const saved = check(await db().from('companions').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', companion.id).select(COMPANION_COLUMNS).single());
    await announceCompanion(member.campaignId, companion.id, patch.name !== undefined ? { label: patch.name } : {});
    res.status(200).json({ companion: companionPayload(saved, owner) });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const { companion } = await requireCompanion(member, req.query.cid);
    const maps = check(await db().from('map_tokens').select('map_id').eq('companion_id', companion.id));
    check(await db().from('map_tokens').delete().eq('companion_id', companion.id));
    check(await db().from('companions').delete().eq('id', companion.id));
    await removeImage(companion.image_url);
    const { broadcast } = await import('../../../../../../lib/liveServer');
    for (const mapId of [...new Set(maps.map(m => m.map_id))]) await broadcast(member.campaignId, 'tokens', { mapId });
    res.status(200).json({ ok: true });
  },
});
