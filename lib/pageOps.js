// Operaciones con varias páginas a la vez (explorador del DM) y cambios de
// nombre de imágenes. Solo servidor.

import { HttpError, db, check } from './api';
import { MD_IMAGE_RE, WIKI_IMAGE_RE, imageBaseName, normalizeSlug } from './wiki';
import { normalizeAppearance } from './pages';
import { removeImage } from './media';
import { storageKey } from './storage';

const MAX = 500;

export function cleanSlugs(list) {
  if (!Array.isArray(list) || !list.length) throw new HttpError(400, 'Elige alguna página');
  const out = [...new Set(list.map(normalizeSlug).filter(Boolean))];
  if (!out.length) throw new HttpError(400, 'Elige alguna página');
  if (out.length > MAX) throw new HttpError(400, `Como mucho ${MAX} páginas de una vez`);
  return out;
}

// Postgres corta las listas muy largas en «in»: de 100 en 100.
async function inChunks(slugs, fn) {
  const out = [];
  for (let i = 0; i < slugs.length; i += 100) out.push(...((await fn(slugs.slice(i, i + 100))) || []));
  return out;
}

export async function setVisibility(campaignId, slugs, visibility, allowedUsers, username) {
  if (!['all', 'dm', 'players'].includes(visibility)) throw new HttpError(400, 'Visibilidad no válida');
  const users = visibility === 'players' ? [...new Set((allowedUsers || []).map(String).filter(Boolean))].slice(0, 100) : [];
  if (visibility === 'players' && !users.length) throw new HttpError(400, 'Elige al menos un jugador');
  const rows = await inChunks(slugs, async part => check(await db().from('pages')
    .update({ visibility, allowed_users: users, web_edited: true, updated_by: username })
    .eq('campaign_id', campaignId).in('slug', part).select('slug')));
  return rows.length;
}

export async function setSpoilers(campaignId, slugs, value, username) {
  const rows = await inChunks(slugs, async part => check(await db().from('pages')
    .update({ spoilers: Boolean(value), web_edited: true, updated_by: username })
    .eq('campaign_id', campaignId).in('slug', part).select('slug')));
  return rows.length;
}

export async function deletePages(campaignId, slugs) {
  const gone = await inChunks(slugs, async part => check(await db().from('pages').delete()
    .eq('campaign_id', campaignId).in('slug', part).select('slug, appearance')));
  for (const g of gone) {
    const icon = normalizeAppearance(g.appearance)?.icon;
    if (icon?.type === 'image') await removeImage(icon.path);
  }
  await inChunks(slugs, async part => check(await db().from('favorites').delete().eq('campaign_id', campaignId).in('slug', part)));
  return gone.length;
}

// Nuevas rutas al mover a «to». Si se ha elegido una carpeta entera (todas
// sus páginas, y tiene más de una), se mueve la carpeta con su nombre y sus
// subcarpetas; si no, cada página va directamente a la carpeta de destino.
export function movePlan(slugs, to, allSlugs = slugs) {
  const target = to ? normalizeSlug(to) : '';
  if (to && !target) throw new HttpError(400, 'La carpeta de destino no es válida (no uses [ ] | # ^ \\)');
  const chosen = new Set(slugs);
  const under = folder => allSlugs.filter(s => s === folder || s.startsWith(`${folder}/`));
  const whole = folder => { const u = under(folder); return u.length > 1 && u.every(s => chosen.has(s)); };
  return slugs.map(from => {
    const parts = from.split('/');
    let base = parts.slice(0, -1).join('/');
    for (let i = 1; i < parts.length; i++) {
      const folder = parts.slice(0, i).join('/');
      if (whole(folder)) { base = parts.slice(0, i - 1).join('/'); break; }
    }
    const rest = base ? from.slice(base.length + 1) : from;
    return { from, to: target ? `${target}/${rest}` : rest };
  });
}

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// [[Vieja/Ruta]] · [[Vieja/Ruta|alias]] · [[Vieja/Ruta#título]] → ruta nueva.
export function rewriteLinks(content, map) {
  let out = content || '';
  for (const [from, to] of map) {
    out = out.replace(new RegExp(`(\\[\\[)${escapeRe(from)}(?=[\\]|#^])`, 'gi'), `$1${to}`);
  }
  return out;
}

export async function movePages(campaignId, slugs, to, username) {
  const all = check(await db().from('pages').select('id, slug, content').eq('campaign_id', campaignId));
  const plan = movePlan(slugs, to, all.map(p => p.slug)).filter(p => p.from !== p.to && all.some(x => x.slug === p.from));
  if (!plan.length) return { moved: 0, skipped: [], plan: [] };
  const taken = new Set(all.map(p => p.slug.toLowerCase()));
  plan.forEach(p => taken.delete(p.from.toLowerCase()));
  const skipped = [];
  const ok = [];
  for (const p of plan) {
    if (taken.has(p.to.toLowerCase())) { skipped.push({ slug: p.from, reason: `ya existe «${p.to}»` }); continue; }
    if (p.to.length > 300) { skipped.push({ slug: p.from, reason: 'la ruta nueva es demasiado larga' }); continue; }
    taken.add(p.to.toLowerCase());
    ok.push(p);
  }
  // Primero a una ruta temporal, por si una ruta nueva coincide con una vieja.
  const bySlug = new Map(all.map(p => [p.slug, p]));
  for (const p of ok) {
    check(await db().from('pages').update({ slug: `__mov__/${bySlug.get(p.from).id}` }).eq('id', bySlug.get(p.from).id));
  }
  for (const p of ok) {
    check(await db().from('pages').update({ slug: p.to, web_edited: true, updated_by: username }).eq('id', bySlug.get(p.from).id));
  }
  const map = ok.map(p => [p.from, p.to]).sort((a, b) => b[0].length - a[0].length);
  // Enlaces escritos con la ruta completa.
  for (const page of all) {
    const next = rewriteLinks(page.content, map);
    if (next !== page.content) check(await db().from('pages').update({ content: next, web_edited: true }).eq('id', page.id));
  }
  await fixReferences(campaignId, new Map(map));
  return { moved: ok.length, skipped, plan: ok };
}

// Otros sitios que guardan rutas de páginas.
async function fixReferences(campaignId, map) {
  const swap = s => map.get(s) || s;
  const pins = check(await db().from('world_pins').select('id, page_slug').eq('campaign_id', campaignId)).filter(p => p.page_slug);
  for (const pin of pins) if (map.has(pin.page_slug)) check(await db().from('world_pins').update({ page_slug: swap(pin.page_slug) }).eq('id', pin.id));
  const sessions = check(await db().from('game_sessions').select('id, page_slugs').eq('campaign_id', campaignId));
  for (const s of sessions) {
    if ((s.page_slugs || []).some(x => map.has(x))) check(await db().from('game_sessions').update({ page_slugs: s.page_slugs.map(swap) }).eq('id', s.id));
  }
  const events = check(await db().from('timeline_events').select('id, page_slugs').eq('campaign_id', campaignId));
  for (const e of events) {
    if ((e.page_slugs || []).some(x => map.has(x))) check(await db().from('timeline_events').update({ page_slugs: e.page_slugs.map(swap) }).eq('id', e.id));
  }
  const favs = check(await db().from('favorites').select('username, slug').eq('campaign_id', campaignId));
  for (const f of favs) {
    if (map.has(f.slug)) check(await db().from('favorites').update({ slug: swap(f.slug) }).eq('campaign_id', campaignId).eq('username', f.username).eq('slug', f.slug));
  }
  const camp = check(await db().from('campaigns').select('home').eq('id', campaignId).maybeSingle());
  if (camp?.home?.blocks?.some(b => (b.slugs || []).some(x => map.has(x)))) {
    const home = { ...camp.home, blocks: camp.home.blocks.map(b => (b.slugs ? { ...b, slugs: b.slugs.map(swap) } : b)) };
    check(await db().from('campaigns').update({ home }).eq('id', campaignId));
  }
}

// ─── Imágenes ───────────────────────────────────────────────────────────────

// Cambia en un texto las referencias a la imagen `fromKey` por `toName`.
export function renameImageRefs(content, fromKey, toName) {
  const text = content || '';
  let out = text.replace(new RegExp(WIKI_IMAGE_RE.source, 'gi'), (m, ref, size) =>
    (storageKey(imageBaseName(ref)) === fromKey ? `![[${toName}${size !== undefined ? `|${size}` : ''}]]` : m));
  out = out.replace(new RegExp(MD_IMAGE_RE.source, 'gi'), (m, alt, ref) => {
    if (/^(https?:)?\/\//i.test(ref) || storageKey(imageBaseName(ref)) !== fromKey) return m;
    return `![${alt}](<${toName}>)`;
  });
  return out;
}
