// Compañeros de una ficha (su dueño y el DM).
//   GET               → { companions }
//   POST { name, kind } → crea uno (con los valores iniciales de la plantilla)
//   PUT { order: [ids] } → los reordena

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';
import { requireSheet } from '../../../../../../lib/sheets';
import { defaultData } from '../../../../../../lib/sheetTemplates';
import { COMPANION_COLUMNS, MAX_PER_SHEET, cleanKind, cleanName, companionPayload, loadCompanionTemplate } from '../../../../../../lib/companions';

async function list(sheet) {
  return check(await db().from('companions').select(COMPANION_COLUMNS).eq('sheet_id', sheet.id).order('position', { ascending: true }).order('created_at', { ascending: true }));
}

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const sheet = await requireSheet(member, req.query.id);
    res.status(200).json({ companions: (await list(sheet)).map(c => companionPayload(c, sheet.username)) });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const sheet = await requireSheet(member, req.query.id);
    const existing = await list(sheet);
    if (existing.length >= MAX_PER_SHEET) throw new HttpError(400, `Como mucho ${MAX_PER_SHEET} compañeros por personaje`);
    const template = await loadCompanionTemplate(member.campaignId);
    const row = check(await db().from('companions').insert({
      campaign: member.campaignId, sheet_id: sheet.id, name: cleanName(req.body?.name), kind: cleanKind(req.body?.kind),
      data: defaultData(template), position: existing.length,
    }).select(COMPANION_COLUMNS).single());
    res.status(201).json({ companion: companionPayload(row, sheet.username) });
  },

  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const sheet = await requireSheet(member, req.query.id);
    const order = Array.isArray(req.body?.order) ? req.body.order.map(String) : [];
    const existing = await list(sheet);
    const ids = new Set(existing.map(c => c.id));
    const sorted = [...order.filter(id => ids.has(id)), ...existing.map(c => c.id).filter(id => !order.includes(id))];
    await Promise.all(sorted.map((id, i) => db().from('companions').update({ position: i }).eq('id', id)));
    res.status(200).json({ companions: (await list(sheet)).map(c => companionPayload(c, sheet.username)) });
  },
});
