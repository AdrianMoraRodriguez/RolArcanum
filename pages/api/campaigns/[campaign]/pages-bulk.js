// Operaciones del explorador con varias páginas (DM).
//   POST { action: 'visibility', slugs, visibility: 'all'|'dm'|'players', allowedUsers? }
//   POST { action: 'spoilers', slugs, value }
//   POST { action: 'move', slugs, to }          → { moved, skipped, plan }
//   POST { action: 'delete', slugs }
//   POST { action: 'export', slugs }            → { pages } (para descargar en .md)

import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { cleanSlugs, deletePages, movePages, setSpoilers, setVisibility } from '../../../../lib/pageOps';
import { broadcast } from '../../../../lib/liveServer';

export const config = { api: { bodyParser: { sizeLimit: '512kb' } } };

export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const b = req.body || {};
    const slugs = cleanSlugs(b.slugs);
    let out;
    switch (b.action) {
      case 'visibility':
        out = { changed: await setVisibility(member.campaignId, slugs, b.visibility, b.allowedUsers, member.username) };
        break;
      case 'spoilers':
        out = { changed: await setSpoilers(member.campaignId, slugs, b.value, member.username) };
        break;
      case 'move':
        out = await movePages(member.campaignId, slugs, String(b.to || ''), member.username);
        break;
      case 'delete':
        out = { deleted: await deletePages(member.campaignId, slugs) };
        break;
      case 'export': {
        const rows = [];
        for (let i = 0; i < slugs.length; i += 100) {
          rows.push(...check(await db().from('pages')
            .select('slug, title, content, visibility, allowed_users, spoilers, is_index, is_subindex, kind, enemy')
            .eq('campaign_id', member.campaignId).in('slug', slugs.slice(i, i + 100))));
        }
        return res.status(200).json({ pages: rows });
      }
      default:
        throw new HttpError(400, 'Operación desconocida');
    }
    await broadcast(member.campaignId, 'pages', {});
    res.status(200).json(out);
  },
});
