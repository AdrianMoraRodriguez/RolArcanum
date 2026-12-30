#!/usr/bin/env node
// Recomprime las imágenes que ya hay en Supabase Storage (bucket campaign-images)
// para que ocupen menos y gasten menos transferencia.
//
//   node tools/optimizar-imagenes.mjs            solo mira la lista (no descarga nada)
//   node tools/optimizar-imagenes.mjs --aplicar  lo hace
//
// · Pasa a WebP las PNG/JPEG de más de 200 KB, con el MISMO tamaño en píxeles y
//   el MISMO nombre (las páginas no cambian). Solo si se quedan en menos del 80 %.
// · Antes de sustituir nada guarda la original en ./copia-imagenes/<ruta>, así
//   no se pierde nada: con --restaurar se vuelven a subir las originales.
// · No toca GIF (animaciones) ni SVG.
// · Lee NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY de .env.local.
//
// Sin --aplicar solo pide la lista de archivos (casi no gasta transferencia).
// Con --aplicar descarga cada imagen grande una vez (cuenta como transferencia
// de Supabase, como mucho lo que ocupen esas imágenes). Hazlo una sola vez.

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BACKUP = path.join(process.cwd(), 'copia-imagenes');
const BUCKET = 'campaign-images';
const APPLY = process.argv.includes('--aplicar');
const RESTORE = process.argv.includes('--restaurar');
const MIN_BYTES = 200 * 1024;

for (const line of (fs.existsSync(path.join(ROOT, '.env.local')) ? fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8') : '').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local'); process.exit(1); }
const store = createClient(url, key, { auth: { persistSession: false } }).storage.from(BUCKET);

const mb = n => `${(n / 1048576).toFixed(1)} MB`;

async function listAll(prefix = '') {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await store.list(prefix, { limit: 1000, offset });
    if (error) throw error;
    for (const o of data || []) {
      const full = prefix ? `${prefix}/${o.name}` : o.name;
      if (o.id === null) out.push(...await listAll(full));
      else {
        const ext = o.name.split('.').pop().toLowerCase();
        const byExt = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', bmp: 'image/bmp' }[ext] || '';
        out.push({ path: full, size: o.metadata?.size || 0, type: o.metadata?.mimetype || byExt });
      }
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function restore() {
  if (!fs.existsSync(BACKUP)) { console.log('No hay copia en', BACKUP); return; }
  const files = [];
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => (e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.join(d, e.name))));
  walk(BACKUP);
  for (const f of files) {
    const rel = path.relative(BACKUP, f).split(path.sep).join('/');
    const meta = JSON.parse(fs.existsSync(`${f}.json`) ? fs.readFileSync(`${f}.json`, 'utf8') : '{}');
    if (f.endsWith('.json')) continue;
    const { error } = await store.upload(rel, fs.readFileSync(f), { upsert: true, contentType: meta.type || undefined });
    console.log(error ? `✗ ${rel}: ${error.message}` : `↩ ${rel}`);
  }
}

async function main() {
  if (RESTORE) return restore();
  console.log('Leyendo el almacén…');
  const all = await listAll();
  const total = all.reduce((a, o) => a + o.size, 0);
  console.log(`${all.length} archivos · ${mb(total)} en total (el plan gratis permite 1024 MB)\n`);
  const candidates = all.filter(o => o.size >= MIN_BYTES && /^image\/(png|jpe?g|bmp)$/i.test(o.type || '') )
    .sort((a, b) => b.size - a.size);
  const bigTotal = candidates.reduce((a, o) => a + o.size, 0);
  console.log(`${candidates.length} imágenes de más de 200 KB en PNG/JPEG: ${mb(bigTotal)}.`);
  if (!APPLY) {
    for (const o of candidates.slice(0, 15)) console.log(`  ${mb(o.size).padStart(8)}  ${o.path}`);
    if (candidates.length > 15) console.log(`  … y ${candidates.length - 15} más`);
    console.log(`\nNo se ha descargado nada. Al recomprimirlas suelen quedarse en un 10-30 %: el almacén`);
    console.log(`pasaría de ${mb(total)} a unos ${mb(total - bigTotal * 0.75)}. Descargarlas para recomprimirlas gasta ${mb(bigTotal)} de transferencia.`);
    console.log('\nPara hacerlo: node tools/optimizar-imagenes.mjs --aplicar');
    return;
  }
  console.log('Optimizando…\n');

  let before = 0, after = 0, done = 0, skipped = 0;
  const queue = [...candidates];
  const worker = async () => {
    while (queue.length) {
      const o = queue.shift();
      try {
        const { data, error } = await store.download(o.path);
        if (error) throw error;
        const buf = Buffer.from(await data.arrayBuffer());
        const png = /png|bmp/i.test(o.type);
        const meta = await sharp(buf, { failOn: 'none' }).metadata();
        if ((meta.pages || 1) > 1) { skipped++; continue; }
        const out = await sharp(buf, { failOn: 'none' }).rotate()
          .webp(png ? { quality: 90, smartSubsample: true, effort: 5 } : { quality: 86, effort: 4 }).toBuffer();
        if (out.length >= buf.length * 0.8) { skipped++; continue; }
        before += buf.length; after += out.length; done++;
        console.log(`  ${mb(buf.length).padStart(8)} → ${mb(out.length).padStart(8)}  ${o.path}`);
        if (APPLY) {
          const file = path.join(BACKUP, ...o.path.split('/'));
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, buf);
          fs.writeFileSync(`${file}.json`, JSON.stringify({ type: o.type }));
          const up = await store.upload(o.path, out, { upsert: true, contentType: 'image/webp', cacheControl: '31536000' });
          if (up.error) throw up.error;
        }
      } catch (err) { console.log(`  ✗ ${o.path}: ${err.message || err}`); }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  console.log(`\n${done} imágenes: ${mb(before)} → ${mb(after)} (ahorro de ${mb(before - after)}${before ? `, ${Math.round((1 - after / before) * 100)} %` : ''}) · ${skipped} no merecían la pena`);
  console.log(`El almacén ha pasado de ${mb(total)} a ${mb(total - before + after)}.`);
  console.log(`\nHecho. Las originales están en ${BACKUP} (con --restaurar se vuelven a subir).`);
}

main().catch(err => { console.error(err); process.exit(1); });
