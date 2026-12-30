// Galería de imágenes de la wiki (DM): las que hay subidas, dónde se usan,
// borrar y cambiar de nombre (actualizando las páginas que las usan).
//   GET                    → { images: [{ name, key, size, type, url, uses: [{ slug, title }] }] }
//   DELETE { names }       → borra esas imágenes
//   PATCH { from, to }     → renombra; devuelve { name, pages } (páginas cambiadas)

import { bumpMediaRev } from '../../../../lib/mediaRev';
import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { extractImageNames, imageBaseName, IMAGE_EXTENSIONS } from '../../../../lib/wiki';
import { bucket, imagePath, nameFromKey, storageKey } from '../../../../lib/storage';
import { renameImageRefs } from '../../../../lib/pageOps';
import { normalizeHome } from '../../../../lib/home';

export const config = { api: { bodyParser: { sizeLimit: '64kb' } } };

// Archivos sueltos de la carpeta de la campaña (las imágenes de la wiki; lo de
// las subcarpetas son mapas, fichas, iconos… y no se toca aquí).
async function listImages(campaignId) {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await bucket().list(campaignId, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw error;
    for (const obj of data || []) if (obj.id !== null && obj.name !== '.emptyFolderPlaceholder') files.push(obj);
    if (!data || data.length < 1000) break;
  }
  return files;
}

async function usage(campaignId) {
  const [pages, camp] = await Promise.all([
    db().from('pages').select('slug, title, content').eq('campaign_id', campaignId),
    db().from('campaigns').select('home').eq('id', campaignId).maybeSingle(),
  ]);
  const uses = new Map(); // clave → [{ slug, title }]
  const add = (name, ref) => { const k = storageKey(name); if (!uses.has(k)) uses.set(k, []); uses.get(k).push(ref); };
  for (const p of check(pages)) for (const n of extractImageNames(p.content)) add(n, { slug: p.slug, title: p.title });
  for (const b of normalizeHome(check(camp)?.home, campaignId)?.blocks || []) {
    if (b.type === 'text') for (const n of extractImageNames(b.content)) add(n, { slug: null, title: 'Inicio de la campaña' });
  }
  return uses;
}

const cleanName = raw => imageBaseName(String(raw || '')).replace(/[[\]|#^]/g, '').trim();

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const [files, uses] = await Promise.all([listImages(member.campaignId), usage(member.campaignId)]);
    const base = `/api/campaigns/${encodeURIComponent(member.campaignId)}/images/`;
    const images = files.map(f => {
      const name = nameFromKey(f.name);
      return {
        name,
        key: f.name,
        size: f.metadata?.size ?? null,
        type: f.metadata?.mimetype || null,
        updatedAt: f.updated_at || f.created_at || null,
        url: base + encodeURIComponent(name),
        uses: uses.get(f.name) || [],
      };
    });
    res.status(200).json({ images });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const names = Array.isArray(req.body?.names) ? req.body.names.map(cleanName).filter(Boolean).slice(0, 500) : [];
    if (!names.length) throw new HttpError(400, 'Elige alguna imagen');
    const paths = [...new Set(names.map(n => imagePath(member.campaignId, n)))];
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await bucket().remove(paths.slice(i, i + 100));
      if (error) throw error;
    }
    // Si luego se sube otra con el mismo nombre, que nadie vea la vieja de caché.
    await bumpMediaRev(member.campaignId);
    res.status(200).json({ deleted: paths.length });
  },

  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const from = cleanName(req.body?.from);
    let to = cleanName(req.body?.to);
    if (!from || !to) throw new HttpError(400, 'Falta el nombre');
    const extOf = n => (n.lastIndexOf('.') > 0 ? n.slice(n.lastIndexOf('.') + 1).toLowerCase() : '');
    // Si no pone extensión, se conserva la de antes.
    if (!IMAGE_EXTENSIONS.includes(extOf(to))) to = `${to}.${extOf(from)}`;
    if (extOf(to) !== extOf(from) && !(['jpg', 'jpeg'].includes(extOf(to)) && ['jpg', 'jpeg'].includes(extOf(from)))) {
      throw new HttpError(400, 'No se puede cambiar el formato de la imagen, solo el nombre');
    }
    if (to.length > 120) throw new HttpError(400, 'El nombre es demasiado largo');
    const fromKey = storageKey(from);
    const toKey = storageKey(to);
    if (fromKey === toKey) return res.status(200).json({ name: to, pages: [] });

    const { error } = await bucket().move(`${member.campaignId}/${fromKey}`, `${member.campaignId}/${toKey}`);
    if (error) {
      if (/exist|duplicate/i.test(error.message || '')) throw new HttpError(409, `Ya hay una imagen que se llama «${to}»`);
      if (/not.?found/i.test(error.message || '')) throw new HttpError(404, 'Esa imagen ya no existe');
      throw error;
    }
    await bumpMediaRev(member.campaignId);
    // Las páginas que la usaban pasan a usar el nombre nuevo.
    const pages = check(await db().from('pages').select('id, slug, title, content').eq('campaign_id', member.campaignId));
    const changed = [];
    for (const p of pages) {
      const next = renameImageRefs(p.content, fromKey, to);
      if (next !== p.content) {
        check(await db().from('pages').update({ content: next, web_edited: true, updated_by: member.username }).eq('id', p.id));
        changed.push({ slug: p.slug, title: p.title });
      }
    }
    const camp = check(await db().from('campaigns').select('home').eq('id', member.campaignId).maybeSingle());
    if (camp?.home?.blocks?.length) {
      const blocks = camp.home.blocks.map(b => (b.type === 'text' ? { ...b, content: renameImageRefs(b.content, fromKey, to) } : b));
      if (JSON.stringify(blocks) !== JSON.stringify(camp.home.blocks)) check(await db().from('campaigns').update({ home: { ...camp.home, blocks } }).eq('id', member.campaignId));
    }
    res.status(200).json({ name: to, pages: changed });
  },
});
