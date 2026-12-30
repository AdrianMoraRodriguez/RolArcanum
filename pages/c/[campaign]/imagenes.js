// Galería de imágenes de la wiki (DM): ver lo que hay subido, cómo se llama
// (para usarlo con ![[nombre]] sin volver a subirlo), dónde se usa, cambiarle
// el nombre y borrar lo que ya no se usa.

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CampaignShell from '../../../components/CampaignShell';
import SmartImg from '../../../components/SmartImg';
import { Button, ErrorText, Input, Modal, copyToClipboard } from '../../../components/ui';
import { api } from '../../../lib/client';
import { wikiHref } from '../../../lib/wiki';
import { fitImage } from '../../../lib/imageFit';

const seg = on => ({
  padding: '6px 11px', borderRadius: '8px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
  border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`, background: on ? 'color-mix(in srgb, var(--accent) 18%, transparent)' : 'transparent',
  color: on ? 'var(--text-1)' : 'var(--text-4)',
});
const kb = n => (n == null ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
// Patrón de cuadros para que se note la transparencia.
const checker = 'repeating-conic-gradient(rgba(255,255,255,0.06) 0% 25%, transparent 0% 50%) 50% / 16px 16px';

function Detail({ img, ctx, onClose, onChanged }) {
  const [name, setName] = useState(img.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const base = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/gallery`;
  const rename = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api(base, { method: 'PATCH', body: { from: img.name, to: name } });
      onChanged(`Ahora se llama «${r.name}»${r.pages.length ? ` · actualizadas ${r.pages.length} ${r.pages.length === 1 ? 'página' : 'páginas'}` : ''}`);
    } catch (err) { setError(err.message); setBusy(false); }
  };
  const remove = async () => {
    const msg = img.uses.length
      ? `«${img.name}» se usa en ${img.uses.length} ${img.uses.length === 1 ? 'sitio' : 'sitios'}: allí dejará de verse. ¿Borrarla igualmente?`
      : `¿Borrar «${img.name}»?`;
    if (!confirm(msg)) return;
    setBusy(true); setError(null);
    try { await api(base, { method: 'DELETE', body: { names: [img.name] } }); onChanged(`Borrada «${img.name}»`); }
    catch (err) { setError(err.message); setBusy(false); }
  };
  const copy = async () => { await copyToClipboard(`![[${img.name}]]`); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  return (
    <Modal open onClose={onClose} title={img.name} width={620}>
      <div style={{ borderRadius: 10, overflow: 'hidden', background: checker, border: '1px solid var(--border)', display: 'grid', placeItems: 'center', maxHeight: '46vh' }}>
        <img src={img.url} alt={img.name} style={{ maxWidth: '100%', maxHeight: '46vh', objectFit: 'contain', display: 'block' }} />
      </div>
      <div style={{ color: 'var(--text-5)', fontSize: 12.5, margin: '8px 0 14px' }}>{[kb(img.size), img.type].filter(Boolean).join(' · ')}</div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
        <code style={{ flex: '1 1 220px', padding: '8px 10px', borderRadius: 8, background: 'var(--bg-hover)', border: '1px solid var(--border)', color: 'var(--text-2)', fontSize: 13, overflowWrap: 'anywhere' }}>![[{img.name}]]</code>
        <Button size="sm" onClick={copy}>{copied ? '✓ Copiado' : '📋 Copiar'}</Button>
      </div>

      <label style={{ display: 'block', color: 'var(--text-5)', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Nombre</label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Input value={name} onChange={e => setName(e.target.value)} style={{ flex: '1 1 240px' }} maxLength={120} onKeyDown={e => { if (e.key === 'Enter' && name.trim() && name !== img.name) rename(); }} />
        <Button onClick={rename} disabled={busy || !name.trim() || name.trim() === img.name}>✏️ Renombrar</Button>
      </div>
      <p style={{ color: 'var(--text-6)', fontSize: 12, lineHeight: 1.5, margin: '6px 0 14px' }}>
        Las páginas que la usan se actualizan solas. Si la imagen viene de Obsidian, cámbiale también el nombre en el vault.
      </p>

      <div style={{ color: 'var(--text-5)', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Dónde se usa</div>
      {img.uses.length ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 14 }}>
          {img.uses.map((u, i) => (u.slug
            ? <Link key={i} href={wikiHref(ctx.campaign.id, u.slug)} style={{ color: 'var(--accent-2)', fontSize: 13.5 }}>📄 {u.title}</Link>
            : <span key={i} style={{ color: 'var(--text-3)', fontSize: 13.5 }}>🏰 {u.title}</span>))}
        </div>
      ) : <div style={{ color: '#fcd34d', fontSize: 13, marginBottom: 14 }}>No se usa en ninguna página.</div>}

      <ErrorText>{error}</ErrorText>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', marginTop: 8 }}>
        <Button variant="danger" onClick={remove} disabled={busy}>🗑 Borrar</Button>
        <Button onClick={onClose}>Cerrar</Button>
      </div>
    </Modal>
  );
}

function Gallery({ ctx }) {
  const base = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/gallery`;
  const [images, setImages] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('name');
  const [open, setOpen] = useState(null);
  const [picked, setPicked] = useState(() => new Set());
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const load = useCallback(() => api(base).then(d => { setImages(d.images); setError(null); }).catch(err => setError(err.message)), [base]);
  useEffect(() => { load(); }, [load]);

  const unused = images?.filter(i => !i.uses.length) || [];
  const list = useMemo(() => {
    if (!images) return [];
    let l = images.filter(i => (filter === 'unused' ? !i.uses.length : filter === 'used' ? i.uses.length : true));
    if (q) l = l.filter(i => i.name.includes(q.toLowerCase()));
    return [...l].sort((a, b) => (sort === 'size' ? (b.size || 0) - (a.size || 0) : sort === 'date' ? String(b.updatedAt).localeCompare(String(a.updatedAt)) : a.name.localeCompare(b.name, 'es')));
  }, [images, filter, q, sort]);
  const totalSize = images?.reduce((a, i) => a + (i.size || 0), 0) || 0;

  const changed = msg => { setOpen(null); setNotice(msg); setPicked(new Set()); load(); setTimeout(() => setNotice(null), 6000); };
  const removePicked = async () => {
    const names = [...picked];
    const used = images.filter(i => picked.has(i.name) && i.uses.length).length;
    if (!confirm(`¿Borrar ${names.length} ${names.length === 1 ? 'imagen' : 'imágenes'}?${used ? ` ${used} se ${used === 1 ? 'usa' : 'usan'} en alguna página y allí dejarán de verse.` : ''}`)) return;
    setBusy(true);
    try { await api(base, { method: 'DELETE', body: { names } }); changed(`Borradas ${names.length}`); }
    catch (err) { setError(err.message); }
    setBusy(false);
  };
  const upload = async files => {
    setBusy(true); setError(null);
    let n = 0;
    try {
      for (const f of files) {
        const file = await fitImage(f);
        const res = await fetch(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/images`, { method: 'POST', headers: { 'X-Filename': encodeURIComponent(file.name) }, body: file, credentials: 'same-origin' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.message || `No se pudo subir ${f.name}`);
        n++;
      }
      changed(`Subidas ${n}`);
    } catch (err) { setError(err.message); if (n) load(); }
    setBusy(false);
  };

  return (
    <div style={{ padding: 'clamp(16px, 3vw, 32px) clamp(12px, 3vw, 36px)', maxWidth: 1200, paddingBottom: picked.size ? 100 : undefined }}>
      <style>{`.gal-card:hover { border-color: var(--accent-dim) !important; } .gal-card:hover .gal-pick { opacity: 1 !important; }`}</style>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ flex: '1 1 260px' }}>
          <h1 style={{ color: 'var(--text-1)', fontSize: 22, margin: '0 0 4px' }}>🖼️ Imágenes</h1>
          <p style={{ color: 'var(--text-5)', fontSize: 13.5, margin: 0 }}>
            {images ? `${images.length} imágenes · ${kb(totalSize)}${unused.length ? ` · ${unused.length} sin usar` : ''}` : 'Cargando…'}
          </p>
        </div>
        <Button onClick={() => fileRef.current?.click()} disabled={busy}>⬆️ Subir</Button>
        <input ref={fileRef} type="file" multiple accept="image/*" hidden onChange={e => { const f = [...(e.target.files || [])]; e.target.value = ''; if (f.length) upload(f); }} />
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <button type="button" style={seg(filter === 'all')} onClick={() => setFilter('all')}>Todas</button>
        <button type="button" style={seg(filter === 'used')} onClick={() => setFilter('used')}>En uso</button>
        <button type="button" style={seg(filter === 'unused')} onClick={() => setFilter('unused')}>Sin usar{unused.length ? ` (${unused.length})` : ''}</button>
        <select value={sort} onChange={e => setSort(e.target.value)} style={{ ...seg(false), background: 'var(--bg-hover)' }} aria-label="Ordenar">
          <option value="name">Por nombre</option><option value="size">Por tamaño</option><option value="date">Recientes</option>
        </select>
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por nombre…" style={{ flex: '1 1 200px', maxWidth: 320 }} />
        {filter === 'unused' && unused.length > 0 && <Button size="sm" onClick={() => setPicked(new Set(unused.map(i => i.name)))}>Elegir todas las sin usar</Button>}
      </div>
      {notice && <div role="status" style={{ margin: '0 0 12px', padding: '9px 13px', borderRadius: 10, background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', color: '#86efac', fontSize: 13.5 }}>✓ {notice}</div>}
      <ErrorText>{error}</ErrorText>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
        {list.map(img => {
          const on = picked.has(img.name);
          return (
            <div key={img.key} className="gal-card" style={{ position: 'relative', background: 'var(--bg-card)', border: `1px solid ${on ? 'var(--accent)' : 'var(--border-card)'}`, borderRadius: 10, overflow: 'hidden' }}>
              <button type="button" onClick={() => setOpen(img)} style={{ display: 'block', width: '100%', padding: 0, border: 'none', background: checker, cursor: 'pointer', aspectRatio: '1' }} aria-label={`Ver ${img.name}`}>
                <SmartImg src={`${img.url}?w=320`} alt="" loading="lazy" cutoutStyle={{ padding: '8%', boxSizing: 'border-box' }} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </button>
              <label className="gal-pick" style={{ position: 'absolute', top: 6, left: 6, opacity: on || picked.size ? 1 : 0.0, transition: 'opacity 0.12s', background: 'rgba(8,6,14,0.7)', borderRadius: 6, padding: '3px 4px', display: 'flex' }}>
                <input type="checkbox" checked={on} aria-label={`Elegir ${img.name}`} onChange={() => setPicked(p => { const n = new Set(p); if (n.has(img.name)) n.delete(img.name); else n.add(img.name); return n; })} style={{ width: 16, height: 16, accentColor: 'var(--accent)' }} />
              </label>
              {!img.uses.length && <span style={{ position: 'absolute', top: 6, right: 6, fontSize: 10.5, fontWeight: 700, color: '#fcd34d', background: 'rgba(8,6,14,0.75)', borderRadius: 5, padding: '2px 6px' }}>Sin usar</span>}
              <div style={{ padding: '7px 9px 8px' }}>
                <div title={img.name} style={{ color: 'var(--text-2)', fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{img.name}</div>
                <div style={{ color: 'var(--text-6)', fontSize: 11.5 }}>{[kb(img.size), img.uses.length ? `${img.uses.length} ${img.uses.length === 1 ? 'uso' : 'usos'}` : null].filter(Boolean).join(' · ')}</div>
              </div>
            </div>
          );
        })}
      </div>
      {images && !list.length && <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-6)' }}>{images.length ? 'Nada con ese filtro.' : 'Aún no hay imágenes subidas.'}</div>}

      {picked.size > 0 && (
        <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 50, padding: '10px 92px 10px clamp(10px, 3vw, 24px)', background: 'linear-gradient(var(--bg-panel), var(--bg-panel)), #0d0b12', borderTop: '1px solid var(--border)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <strong style={{ color: 'var(--text-1)', fontSize: 14 }}>{picked.size} {picked.size === 1 ? 'elegida' : 'elegidas'}</strong>
          <span style={{ flex: 1 }} />
          <Button size="sm" onClick={() => setPicked(new Set())}>Quitar selección</Button>
          <Button size="sm" variant="danger" onClick={removePicked} disabled={busy}>🗑 Borrar</Button>
        </div>
      )}
      {open && <Detail img={open} ctx={ctx} onClose={() => setOpen(null)} onChanged={changed} />}
    </div>
  );
}

export default function ImagenesPage() {
  return <CampaignShell requireDM>{ctx => <Gallery ctx={ctx} />}</CampaignShell>;
}
