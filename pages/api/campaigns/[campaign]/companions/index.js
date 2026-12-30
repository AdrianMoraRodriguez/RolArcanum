// Compañeros que puedes poner en el combate: los de tus fichas (el DM, todos).
//   GET → { companions: [ { id, name, kind, owner, sheetName, imageUrl } ] }

import { apiHandler, requireMember, db, check } from '../../../../../lib/api';
import { companionImageUrl } from '../../../../../lib/companions';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    let sheets = db().from('character_sheets').select('id, username, character_name').eq('campaign', member.campaignId);
    if (member.role !== 'dm') sheets = sheets.eq('username', member.username);
    const sheetRows = check(await sheets);
    const bySheet = new Map(sheetRows.map(s => [s.id, s]));
    const rows = sheetRows.length
      ? check(await db().from('companions').select('id, campaign, sheet_id, name, kind, image_url, position').in('sheet_id', [...bySheet.keys()]).order('position', { ascending: true }))
      : [];
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({
      companions: rows.map(c => ({
        id: c.id, name: c.name, kind: c.kind || '', sheetId: c.sheet_id,
        owner: bySheet.get(c.sheet_id)?.username, sheetName: bySheet.get(c.sheet_id)?.character_name,
        imageUrl: companionImageUrl(member.campaignId, c),
      })),
    });
  },
});
