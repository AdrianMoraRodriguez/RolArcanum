// Novedades y extras del menú de usuario.
//   GET  → { seen, createdAt, isDev, newSuggestions, isDM }
//   POST { version } → ya ha visto las novedades hasta esa versión

import { apiHandler, requireUser, db, check, HttpError } from '../../../lib/api';
import { RELEASES } from '../../../lib/changelog';

export default apiHandler({
  GET: async (req, res) => {
    const { username } = await requireUser(req);
    const [user, dmOf] = await Promise.all([
      db().from('users').select('seen_version, created_at, is_dev').eq('username', username).single(),
      db().from('campaign_members').select('campaign_id').eq('username', username).eq('role', 'dm').limit(1),
    ]);
    const u = check(user);
    let newSuggestions = 0;
    if (u.is_dev) {
      const r = await db().from('suggestions').select('id', { count: 'exact', head: true }).eq('status', 'nueva');
      newSuggestions = r.count || 0;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({
      seen: u.seen_version || null, createdAt: u.created_at, isDev: Boolean(u.is_dev),
      isDM: check(dmOf).length > 0, newSuggestions,
    });
  },
  POST: async (req, res) => {
    const { username } = await requireUser(req);
    const version = String(req.body?.version || '');
    if (!RELEASES.some(r => r.version === version)) throw new HttpError(400, 'Versión desconocida');
    check(await db().from('users').update({ seen_version: version }).eq('username', username));
    res.status(200).json({ ok: true });
  },
});
