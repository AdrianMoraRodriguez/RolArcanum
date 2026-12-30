// Retrato de un compañero. Lo ve cualquiera de la campaña (sale en el mapa);
// lo cambian su dueño y el DM.

import { apiHandler, requireMember, db, check } from '../../../../../../lib/api';
import { removeImage, sendImage, uploadImage } from '../../../../../../lib/media';
import { announceCompanion, requireCompanion } from '../../../../../../lib/companions';

export const config = { api: { bodyParser: false } };

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const { companion } = await requireCompanion(member, req.query.cid, { edit: false });
    await sendImage(res, companion.image_url, { raw: req.query.raw === '1', w: req.query.w });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const { companion } = await requireCompanion(member, req.query.cid);
    const path = await uploadImage(req, `${member.campaignId}/_companeros/${companion.id}`);
    check(await db().from('companions').update({ image_url: path, updated_at: new Date().toISOString() }).eq('id', companion.id));
    await removeImage(companion.image_url);
    await announceCompanion(member.campaignId, companion.id);
    res.status(200).json({ ok: true });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const { companion } = await requireCompanion(member, req.query.cid);
    check(await db().from('companions').update({ image_url: null }).eq('id', companion.id));
    await removeImage(companion.image_url);
    await announceCompanion(member.campaignId, companion.id);
    res.status(200).json({ ok: true });
  },
});
