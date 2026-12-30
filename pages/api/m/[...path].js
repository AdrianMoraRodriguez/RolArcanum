// Sirve una imagen del almacén con un enlace estable y firmado (lib/mediaUrl).
// Se puede guardar en caché para siempre: el navegador no la vuelve a pedir y
// la CDN de Vercel se la da a los demás sin volver a Supabase. Con ?w=… se
// reduce (miniaturas), también guardada en caché.

import sharp from 'sharp';
import { bucket, mimeFromName } from '../../../lib/storage';
import { snapWidth, verifyMedia } from '../../../lib/mediaUrl';

export const config = { api: { responseLimit: false } };

// Vercel no deja responder más de ~4,5 MB: lo más grande se recomprime.
const MAX_RESPONSE = 4 * 1024 * 1024;
const RESIZABLE = /^image\/(png|jpe?g|webp|avif|bmp)$/i;

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET'); return res.status(405).end(); }
  const segs = Array.isArray(req.query.path) ? req.query.path : [String(req.query.path || '')];
  const path = segs.join('/');
  if (!path || path.includes('..') || !verifyMedia(path, req.query)) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(403).json({ error: 'Enlace no válido o caducado' });
  }

  const { data, error } = await bucket().download(path);
  if (error || !data) {
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.status(404).json({ error: 'Imagen no encontrada' });
  }
  let buf = Buffer.from(await data.arrayBuffer());
  let type = (data.type && data.type !== 'application/octet-stream' ? data.type : null) || mimeFromName(path) || 'application/octet-stream';
  const w = snapWidth(req.query.w);

  if (RESIZABLE.test(type) && (w || buf.length > MAX_RESPONSE)) {
    try {
      const img = sharp(buf, { failOn: 'none' }).rotate();
      const meta = await img.metadata();
      // Sin ?w= no se cambia el tamaño (los mapas usan los píxeles de la imagen
      // como coordenadas): solo se recomprime.
      if ((w && (meta.width || 0) > w) || buf.length > MAX_RESPONSE || (w && type !== 'image/webp')) {
        const pipeline = w ? img.resize({ width: w, height: w * 2, fit: 'inside', withoutEnlargement: true }) : img;
        const out = await pipeline.webp({ quality: w && w <= 640 ? 78 : 86, effort: 4 }).toBuffer();
        if (out.length < buf.length) { buf = out; type = 'image/webp'; }
      }
    } catch { /* si no se puede reducir, va la original */ }
  }

  res.setHeader('Content-Type', type);
  res.setHeader('Content-Length', buf.length);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('CDN-Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Abierta sola en el navegador (un SVG), sin scripts ni nada más.
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox");
  return req.method === 'HEAD' ? res.status(200).end() : res.status(200).send(buf);
}
