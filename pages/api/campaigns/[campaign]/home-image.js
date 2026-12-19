// Imágenes de los bloques del inicio.
//   GET ?b=<bloque>      → la imagen de ese bloque (si puedes ver el bloque)
//   GET ?path=<ruta>     → (DM) una recién subida, para verla antes de guardar
//   POST (DM, archivo en el cuerpo, nombre en X-Filename) → { path, url }

import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { canSeeBlock, normalizeHome } from '../../../../lib/home';
import { sendImage, uploadImage } from '../../../../lib/media';

export const config = { api: { bodyParser: false } };

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const prefix = `${member.campaignId}/home/`;
    if (req.query.path) {
      const path = String(req.query.path);
      if (member.role !== 'dm' || !path.startsWith(prefix) || path.includes('..')) throw new HttpError(404, 'Sin imagen');
      return sendImage(res, path);
    }
    const row = check(await db().from('campaigns').select('home').eq('id', member.campaignId).maybeSingle());
    const block = normalizeHome(row?.home, member.campaignId)?.blocks.find(b => b.id === String(req.query.b || ''));
    if (!block || !block.image || !canSeeBlock(block, member)) throw new HttpError(404, 'Sin imagen');
    return sendImage(res, block.image);
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const path = await uploadImage(req, `${member.campaignId}/home/img`);
    res.status(200).json({
      path,
      url: `/api/campaigns/${encodeURIComponent(member.campaignId)}/home-image?path=${encodeURIComponent(path)}`,
    });
  },
});
