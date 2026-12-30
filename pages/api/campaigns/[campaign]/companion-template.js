// Plantilla de compañero de la campaña. La lee cualquier miembro (llega
// también en GET /api/campaigns/[campaign]); solo el DM la cambia.
//   PUT { template } → la personaliza · PUT { preset } → un preset tal cual
//   PUT { preset: null } → la del mismo sistema que la ficha de personaje

import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { normalizeTemplate } from '../../../../lib/sheetTemplates';
import { COMPANION_PRESETS } from '../../../../lib/companionTemplates';
import { loadCompanionTemplate } from '../../../../lib/companions';

export const config = { api: { bodyParser: { sizeLimit: '1mb' } } };

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    res.status(200).json({ template: await loadCompanionTemplate(member.campaignId) });
  },
  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    if ('preset' in (req.body || {})) {
      const preset = req.body.preset;
      if (preset !== null && !COMPANION_PRESETS[preset]) throw new HttpError(400, 'Ese preset no existe');
      check(await db().from('campaigns').update({ companion_preset: preset, companion_template: null }).eq('id', member.campaignId));
      return res.status(200).json({ template: await loadCompanionTemplate(member.campaignId) });
    }
    let template;
    try { template = normalizeTemplate(req.body?.template); } catch (err) { throw new HttpError(400, err.message); }
    check(await db().from('campaigns').update({ companion_template: template }).eq('id', member.campaignId));
    res.status(200).json({ template });
  },
});
