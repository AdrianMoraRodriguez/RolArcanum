// Foto con botones para cambiarla o quitarla (perfil, personaje del DM, ficha).
// Antes de subirla se puede encajar (mover y acercar) con ImageCropper.
//   crop: { aspects, round, previews } · por defecto, cuadrada (redonda si no es `square`).

import { useRef, useState } from 'react';
import { Avatar, Button, ErrorText } from './ui';
import ImageCropper from './ImageCropper';
import { api } from '../lib/client';

export default function ImagePicker({ url, name, uploadUrl, onDone, size = 72, square = false, label = 'Cambiar foto', crop = null }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [picked, setPicked] = useState(null);
  const cropOpts = crop || { aspects: [['1:1', 1]], round: !square, previews: [{ label: 'Así se verá', w: 64, h: 64, round: !square }] };

  const run = async fn => {
    setBusy(true); setError(null);
    try { await fn(); await onDone?.(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const upload = e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    // Los GIF se suben tal cual (recortarlos les quitaría la animación).
    if (/gif$/i.test(file.type) || /\.gif$/i.test(file.name)) run(() => api(uploadUrl, { method: 'POST', file }));
    else setPicked(file);
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
      <Avatar name={name} url={url} size={size} square={square} ring />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={upload} />
          <Button size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? 'Subiendo…' : label}</Button>
          {url && <Button size="sm" variant="ghost" onClick={() => run(() => api(uploadUrl, { method: 'DELETE' }))} disabled={busy}>Quitar</Button>}
        </div>
        <span style={{ color: 'var(--text-6)', fontSize: '11.5px' }}>PNG, JPG, WEBP o GIF · las fotos grandes se reducen solas</span>
        <ErrorText>{error}</ErrorText>
      </div>
      {picked && (
        <ImageCropper file={picked} {...cropOpts} onCancel={() => setPicked(null)}
          onDone={async f => { setPicked(null); await run(() => api(uploadUrl, { method: 'POST', file: f })); }} />
      )}
    </div>
  );
}
