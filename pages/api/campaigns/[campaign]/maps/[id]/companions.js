// Poner o quitar un compañero en el mapa (su dueño o el DM).
//   POST { companionId, x?, y? } → ficha nueva junto a la del PJ de su dueño
//   DELETE ?companion=<id>
// Responde { map, tokens } como GET del mapa.

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';
import { loadTokens, mapPayload, mapVision, normalizeGrid, requireMap, snapPoint, tokenColumns, visibleTokens } from '../../../../../../lib/maps';
import { requireCompanion } from '../../../../../../lib/companions';
import { broadcast } from '../../../../../../lib/liveServer';

async function reply(res, member, map) {
  const tokens = await loadTokens(map.id, member.campaignId);
  const vision = await mapVision(map, tokens);
  await broadcast(member.campaignId, 'tokens', { mapId: map.id });
  res.status(200).json({ map: mapPayload(map, member, vision, tokens), tokens: visibleTokens(tokens, member, vision) });
}

export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const map = await requireMap(member, req.query.id);
    const { companion, owner } = await requireCompanion(member, String(req.body?.companionId || ''));
    if (!(await tokenColumns()).includes('companion_id')) throw new HttpError(409, 'Falta ejecutar la migración 022 en Supabase');
    const existing = await loadTokens(map.id, member.campaignId);
    if (existing.some(t => t.companion_id === companion.id)) throw new HttpError(409, `${companion.name} ya está en el mapa`);
    const g = normalizeGrid(map.grid);
    const pc = existing.find(t => t.kind === 'pc' && t.owner === owner);
    const b = req.body || {};
    const raw = Number.isFinite(Number(b.x)) && Number.isFinite(Number(b.y))
      ? { x: Number(b.x), y: Number(b.y) }
      : pc ? { x: pc.x + g.size, y: pc.y } : { x: g.offsetX + g.size * 2.5, y: g.offsetY + g.size * 2.5 };
    const p = snapPoint(raw.x, raw.y, map.grid);
    check(await db().from('map_tokens').insert({
      map_id: map.id, kind: 'companion', companion_id: companion.id, owner, label: companion.name,
      x: p.x, y: p.y, size: 1, color: null,
    }).select(await tokenColumns()));
    await reply(res, member, map);
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const map = await requireMap(member, req.query.id);
    const { companion } = await requireCompanion(member, String(req.query.companion || ''));
    check(await db().from('map_tokens').delete().eq('map_id', map.id).eq('companion_id', companion.id));
    await reply(res, member, map);
  },
});
