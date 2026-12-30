// Buzón de sugerencias (general, no de una campaña). Le llega al desarrollador.
//   GET  ?status=… → dev: todas (con cuántas hay de cada estado) · resto: las suyas
//   POST { kind, title, body, page, campaignId } → envía una (cualquiera)
//   PATCH (dev) { id, status?, reply? } → la gestiona; si responde, avisa al autor
//   DELETE ?id= → el dev, o su autor mientras siga sin ver

import { apiHandler, requireUser, db, check, HttpError } from '../../lib/api';
import { notify } from '../../lib/notify';
import { devUsernames, isDev, KINDS, STATUSES } from '../../lib/suggestions';

const COLUMNS = 'id, username, campaign_id, kind, title, body, page, user_agent, status, reply, created_at, updated_at';
const PER_DAY = 20;
const str = (v, max) => String(v ?? '').trim().slice(0, max);

export default apiHandler({
  GET: async (req, res) => {
    const { username } = await requireUser(req);
    const dev = await isDev(username);
    let q = db().from('suggestions').select(COLUMNS).order('created_at', { ascending: false }).limit(300);
    if (!dev) q = q.eq('username', username);
    const status = String(req.query.status || '');
    if (dev && STATUSES[status]) q = q.eq('status', status);
    const items = check(await q);
    let counts = null;
    if (dev) {
      const all = check(await db().from('suggestions').select('status'));
      counts = Object.fromEntries(Object.keys(STATUSES).map(s => [s, all.filter(r => r.status === s).length]));
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({
      isDev: dev, counts,
      items: items.map(r => (dev ? r : { ...r, user_agent: undefined })),
    });
  },

  POST: async (req, res) => {
    const { username } = await requireUser(req);
    const b = req.body || {};
    const title = str(b.title, 120);
    if (!title) throw new HttpError(400, 'Ponle un título');
    const kind = KINDS[b.kind] ? b.kind : 'idea';
    const since = new Date(Date.now() - 86400000).toISOString();
    const recent = await db().from('suggestions').select('id', { count: 'exact', head: true }).eq('username', username).gte('created_at', since);
    if ((recent.count || 0) >= PER_DAY) throw new HttpError(429, 'Ya has enviado muchas hoy. ¡Gracias! Prueba mañana.');
    let campaignId = str(b.campaignId, 60) || null;
    if (campaignId) {
      const m = check(await db().from('campaign_members').select('campaign_id').eq('campaign_id', campaignId).eq('username', username).maybeSingle());
      if (!m) campaignId = null;
    }
    const row = check(await db().from('suggestions').insert({
      username, campaign_id: campaignId, kind, title, body: str(b.body, 4000),
      page: str(b.page, 300) || null, user_agent: str(req.headers['user-agent'], 300) || null,
    }).select(COLUMNS).single());
    const devs = (await devUsernames()).filter(u => u !== username);
    await notify({
      usernames: devs, kind: 'suggestion',
      title: `${KINDS[kind]} de ${username}: ${title}`, body: row.body, link: `/sugerencias#${row.id}`,
    });
    res.status(201).json({ item: row });
  },

  PATCH: async (req, res) => {
    const { username } = await requireUser(req);
    if (!(await isDev(username))) throw new HttpError(403, 'Solo para el desarrollador');
    const b = req.body || {};
    const current = check(await db().from('suggestions').select(COLUMNS).eq('id', String(b.id || '')).maybeSingle());
    if (!current) throw new HttpError(404, 'Esa sugerencia ya no está');
    const patch = { updated_at: new Date().toISOString() };
    if (b.status !== undefined) {
      if (!STATUSES[b.status]) throw new HttpError(400, 'Estado desconocido');
      patch.status = b.status;
    }
    if (b.reply !== undefined) patch.reply = str(b.reply, 2000) || null;
    // Responder la marca como vista.
    if (patch.reply && current.status === 'nueva' && !patch.status) patch.status = 'vista';
    const row = check(await db().from('suggestions').update(patch).eq('id', current.id).select(COLUMNS).single());
    const replied = patch.reply && patch.reply !== current.reply;
    const statusChanged = patch.status && patch.status !== current.status && ['planeada', 'hecha', 'descartada'].includes(patch.status);
    if ((replied || statusChanged) && row.username !== username) {
      await notify({
        usernames: [row.username], kind: 'suggestion',
        title: replied ? `Respuesta a tu sugerencia «${row.title}»` : `Tu sugerencia «${row.title}»: ${STATUSES[row.status].toLowerCase()}`,
        body: replied ? row.reply : '', link: `/sugerencias#${row.id}`, ref: `suggestion:${row.id}`,
      });
    }
    res.status(200).json({ item: row });
  },

  DELETE: async (req, res) => {
    const { username } = await requireUser(req);
    const current = check(await db().from('suggestions').select('id, username, status').eq('id', String(req.query.id || '')).maybeSingle());
    if (!current) throw new HttpError(404, 'Esa sugerencia ya no está');
    const dev = await isDev(username);
    if (!dev && !(current.username === username && current.status === 'nueva')) throw new HttpError(403, 'No puedes borrarla');
    check(await db().from('suggestions').delete().eq('id', current.id));
    res.status(200).json({ ok: true });
  },
});
