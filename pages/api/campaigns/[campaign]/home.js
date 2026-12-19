// Pantalla de inicio de la campaña.
//   GET           → { custom, blocks }  (cada uno ve sus bloques)
//   PUT (DM)      { blocks } → guarda el inicio
//   DELETE (DM)   → vuelve al inicio de siempre

import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { homeImagePaths, homePayload, normalizeHome } from '../../../../lib/home';
import { bucket } from '../../../../lib/storage';

export const config = { api: { bodyParser: { sizeLimit: '1mb' } } };

async function loadHome(campaignId) {
  const row = check(await db().from('campaigns').select('home').eq('id', campaignId).maybeSingle());
  if (!row) throw new HttpError(404, 'Campaña no encontrada');
  return normalizeHome(row.home, campaignId);
}

// Imágenes de <campaña>/home/ que ya no usa ningún bloque (cambiadas, de
// bloques borrados o subidas y descartadas al editar).
async function removeUnused(campaignId, home) {
  try {
    const keep = new Set(homeImagePaths(home));
    const { data, error } = await bucket().list(`${campaignId}/home`, { limit: 1000 });
    if (error || !data) return;
    const stale = data.map(f => `${campaignId}/home/${f.name}`).filter(p => !keep.has(p));
    if (stale.length) await bucket().remove(stale);
  } catch (err) {
    console.error('[home] limpieza de imágenes', err);
  }
}

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const home = await loadHome(member.campaignId);
    res.status(200).json(homePayload(home, member, member.campaignId));
  },

  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const home = normalizeHome({ blocks: req.body?.blocks }, member.campaignId);
    if (!home) throw new HttpError(400, 'Faltan los bloques');
    check(await db().from('campaigns').update({ home }).eq('id', member.campaignId));
    await removeUnused(member.campaignId, home);
    res.status(200).json(homePayload(home, member, member.campaignId));
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    check(await db().from('campaigns').update({ home: null }).eq('id', member.campaignId));
    await removeUnused(member.campaignId, null);
    res.status(200).json(homePayload(null, member, member.campaignId));
  },
});
