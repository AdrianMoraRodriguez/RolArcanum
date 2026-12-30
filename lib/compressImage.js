// Recomprime una imagen al subirla (WebP, mismo tamaño en píxeles). Una
// captura de pantalla en PNG suele quedarse en una décima parte sin que se
// note: ocupa menos en el almacén (1 GB en el plan gratis de Supabase) y
// gasta menos transferencia cada vez que alguien la ve. Solo servidor.

import sharp from 'sharp';

const MIN_BYTES = 200 * 1024;   // las pequeñas se dejan tal cual
const MIN_SAVING = 0.8;          // solo si se queda en menos del 80 %

// → { buf, contentType, changed }
export async function compressImage(buf, ext) {
  const e = String(ext || '').toLowerCase();
  if (!['png', 'jpg', 'jpeg', 'webp', 'bmp'].includes(e) || buf.length < MIN_BYTES) return { buf, contentType: null, changed: false };
  try {
    const img = sharp(buf, { failOn: 'none', animated: true });
    const meta = await img.metadata();
    if ((meta.pages || 1) > 1) return { buf, contentType: null, changed: false }; // animada
    // PNG (capturas, texto, dibujos con transparencia): calidad alta y color sin
    // submuestrear, para que el texto siga nítido. Fotos: 86.
    const png = e === 'png' || e === 'bmp';
    const out = await sharp(buf, { failOn: 'none' }).rotate()
      .webp(png ? { quality: 90, smartSubsample: true, effort: 5 } : { quality: 86, effort: 4 }).toBuffer();
    if (out.length < buf.length * MIN_SAVING) return { buf: out, contentType: 'image/webp', changed: true };
  } catch { /* no se puede leer: va tal cual */ }
  return { buf, contentType: null, changed: false };
}
