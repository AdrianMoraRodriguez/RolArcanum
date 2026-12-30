import { apiHandler, HttpError, requireMember } from '../../../../../lib/api';
import { allPages } from '../../../../../lib/pagesCache';
import { canViewPage, contentForRole, extractImageNames, imageBaseName } from '../../../../../lib/wiki';
import { imagePath } from '../../../../../lib/storage';
import { mediaUrl } from '../../../../../lib/mediaUrl';
import { campaignMediaRev } from '../../../../../lib/mediaRev';
import { streamFromStorage } from '../../../../../lib/media';

// Sirve una imagen del bucket privado. Un DM ve cualquier imagen de su
// campaña; un jugador solo las que aparecen en alguna página que puede ver
// (y fuera de las secciones DM).
async function playerCanSee(member, name) {
  const lower = name.toLowerCase();
  const variants = [...new Set([name, encodeURIComponent(name), name.replace(/ /g, '%20')].map(v => v.toLowerCase()))];
  // Las páginas vienen de la caché del servidor (lib/pagesCache): comprobar
  // cada imagen ya no vuelve a leer la wiki de Supabase.
  const pages = await allPages(member.campaignId);
  return pages.some(page => {
    if (!canViewPage(page, member)) return false;
    const text = String(page.content || '').toLowerCase();
    if (!variants.some(v => text.includes(v))) return false;
    return extractImageNames(contentForRole(page.content, member.role)).some(n => n.toLowerCase() === lower);
  });
}

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const raw = Array.isArray(req.query.name) ? req.query.name.join('/') : String(req.query.name || '');
    const name = imageBaseName(raw);
    if (!name) throw new HttpError(404, 'Imagen no encontrada');

    if (member.role !== 'dm' && !(await playerCanSee(member, name))) {
      throw new HttpError(404, 'Imagen no encontrada');
    }

    if (req.query.raw === '1') return streamFromStorage(res, imagePath(member.campaignId, name));
    const url = mediaUrl(imagePath(member.campaignId, name), { rev: await campaignMediaRev(member.campaignId), w: req.query.w });

    // El enlace de destino es estable (lib/mediaUrl): el navegador recuerda la
    // redirección unas horas y la imagen la tiene en caché mucho más.
    res.setHeader('Cache-Control', 'private, max-age=21600');
    res.redirect(302, url);
  },
});
