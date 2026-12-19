// Editor del inicio (solo DM): marco de cada bloque con asa para moverlo,
// quién lo ve, sus opciones y quitarlo; y el selector para añadir bloques.

import { useEffect, useMemo, useRef, useState } from 'react';
import { DragHandle } from '../Reorder';
import { Button, ErrorText, Input, Modal, inputStyle } from '../ui';
import { api } from '../../lib/client';
import { BLOCK_TYPES, newBlock } from '../../lib/home';

const small = { fontSize: '12px', color: 'var(--text-5)', fontWeight: 600, marginBottom: '4px', display: 'block' };
const row = { display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end' };
const iconBtn = { background: 'none', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text-3)', cursor: 'pointer', fontSize: '13px', padding: '5px 9px', lineHeight: 1.2 };
const seg = on => ({
  padding: '6px 10px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
  border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`, background: on ? 'color-mix(in srgb, var(--accent) 18%, transparent)' : 'transparent',
  color: on ? 'var(--text-1)' : 'var(--text-4)',
});

function Field({ label, children, grow = 1, min = 160 }) {
  return (
    <label style={{ flex: `${grow} 1 ${min}px`, minWidth: 0 }}>
      <span style={small}>{label}</span>
      {children}
    </label>
  );
}

// ── Quién ve el bloque
function Visibility({ block, players, onChange }) {
  const v = block.visibility || 'all';
  const allowed = block.allowedUsers || [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        <button type="button" style={seg(v === 'all')} onClick={() => onChange({ visibility: 'all' })}>👥 Todos</button>
        <button type="button" style={seg(v === 'dm')} onClick={() => onChange({ visibility: 'dm' })}>🔒 Solo DM</button>
        <button type="button" style={seg(v === 'players')} onClick={() => onChange({ visibility: 'players' })}>👤 Algunos</button>
      </div>
      {v === 'players' && (
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {players.length === 0 && <span style={{ color: 'var(--text-6)', fontSize: '12px' }}>No hay jugadores en la campaña.</span>}
          {players.map(p => {
            const on = allowed.includes(p);
            return (
              <button key={p} type="button" style={seg(on)} aria-pressed={on}
                onClick={() => onChange({ allowedUsers: on ? allowed.filter(x => x !== p) : [...allowed, p] })}>{on ? '✓ ' : ''}{p}</button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Imagen: subir o enlace https
function ImageField({ block, campaignId, onChange, label = 'Imagen' }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const upload = async file => {
    if (!file) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/campaigns/${encodeURIComponent(campaignId)}/home-image`, {
        method: 'POST', headers: { 'X-Filename': encodeURIComponent(file.name) }, body: file, credentials: 'same-origin',
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.message || 'No se pudo subir la imagen');
      onChange({ image: d.path, imageUrl: d.url });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const external = /^https:/i.test(block.image || '');
  return (
    <div style={{ flex: '1 1 100%' }}>
      <span style={small}>{label}</span>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        {block.imageUrl && <img src={block.imageUrl} alt="" style={{ width: 64, height: 40, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)' }} />}
        <Button size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? 'Subiendo…' : block.image ? '🔄 Cambiar' : '⬆️ Subir'}</Button>
        {block.image && <Button size="sm" onClick={() => onChange({ image: '', imageUrl: '' })}>Quitar</Button>}
        <Input style={{ flex: '1 1 220px', minWidth: 0 }} placeholder="…o pega un enlace https://" value={external ? block.image : ''}
          onChange={e => { const v = e.target.value.trim(); onChange({ image: v, imageUrl: /^https:\/\//i.test(v) ? v : '' }); }} />
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

// ── Elegir páginas (destacadas)
function PagePicker({ slugs, pages, onChange }) {
  const [q, setQ] = useState('');
  const bySlug = useMemo(() => new Map(pages.map(p => [p.slug, p])), [pages]);
  const matches = q.trim()
    ? pages.filter(p => !slugs.includes(p.slug) && (p.title.toLowerCase().includes(q.toLowerCase()) || p.slug.toLowerCase().includes(q.toLowerCase()))).slice(0, 8)
    : [];
  const move = (i, d) => { const n = slugs.slice(); const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n); };
  return (
    <div style={{ flex: '1 1 100%' }}>
      <span style={small}>Páginas ({slugs.length}/24)</span>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '6px' }}>
        {slugs.map((s, i) => (
          <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '5px 8px', border: '1px solid var(--border)', borderRadius: '8px', fontSize: '13px' }}>
            <span style={{ flex: 1, minWidth: 0, color: bySlug.has(s) ? 'var(--text-2)' : '#f87171', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {bySlug.get(s)?.title || `${s} (ya no existe)`}
            </span>
            <button type="button" style={iconBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir">↑</button>
            <button type="button" style={iconBtn} disabled={i === slugs.length - 1} onClick={() => move(i, 1)} aria-label="Bajar">↓</button>
            <button type="button" style={{ ...iconBtn, color: '#f87171' }} onClick={() => onChange(slugs.filter(x => x !== s))} aria-label="Quitar">✕</button>
          </div>
        ))}
      </div>
      {slugs.length < 24 && (
        <div style={{ position: 'relative' }}>
          <Input placeholder="Busca una página para añadirla…" value={q} onChange={e => setQ(e.target.value)} />
          {matches.length > 0 && (
            <div style={{ position: 'absolute', zIndex: 20, left: 0, right: 0, top: '100%', marginTop: 4, background: 'linear-gradient(var(--bg-panel), var(--bg-panel)), #0d0b12', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', boxShadow: '0 12px 30px rgba(0,0,0,0.5)' }}>
              {matches.map(p => (
                <button key={p.slug} type="button" onClick={() => { onChange([...slugs, p.slug]); setQ(''); }}
                  style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', background: 'none', border: 'none', borderTop: '1px solid var(--border)', color: 'var(--text-2)', cursor: 'pointer', fontSize: '13px' }}>
                  {p.title} <span style={{ color: 'var(--text-6)', fontSize: '11.5px' }}>{p.slug}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function WorldPicker({ value, campaignId, onChange }) {
  const [maps, setMaps] = useState([]);
  useEffect(() => {
    api(`/api/campaigns/${encodeURIComponent(campaignId)}/world`).then(d => setMaps(d.maps || [])).catch(() => {});
  }, [campaignId]);
  return (
    <Field label="Mapa">
      <select style={inputStyle} value={value || ''} onChange={e => onChange(e.target.value)}>
        <option value="">El primero</option>
        {maps.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
    </Field>
  );
}

// Lista editable genérica (citas, enlaces).
function ListEditor({ items, max, empty, render, onChange }) {
  const set = (i, patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div style={{ flex: '1 1 100%', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {items.map((it, i) => (
        <div key={i} style={{ display: 'flex', gap: '6px', alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', gap: '6px', flexWrap: 'wrap' }}>{render(it, p => set(i, p))}</div>
          <button type="button" style={{ ...iconBtn, color: '#f87171', marginTop: 4 }} onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Quitar">✕</button>
        </div>
      ))}
      {items.length < max && <div><Button size="sm" onClick={() => onChange([...items, { ...empty }])}>＋ Añadir</Button></div>}
    </div>
  );
}

// ── Opciones de cada tipo
function Settings({ block, ctx, onChange }) {
  const t = block.type;
  const titleField = (label = 'Título (opcional)', placeholder = '') => (
    <Field label={label}><Input value={block.title || ''} placeholder={placeholder} maxLength={160} onChange={e => onChange({ title: e.target.value })} /></Field>
  );
  switch (t) {
    case 'hero':
      return (
        <div style={row}>
          {titleField('Título', ctx.campaign.name)}
          <Field label="Lema / subtítulo" grow={2} min={220}><textarea style={{ ...inputStyle, minHeight: 54, resize: 'vertical' }} value={block.subtitle || ''} maxLength={400} onChange={e => onChange({ subtitle: e.target.value })} /></Field>
          <ImageField block={block} campaignId={ctx.campaign.id} onChange={onChange} label="Imagen de fondo" />
          <Field label="Altura" min={180}>
            <div style={{ display: 'flex', gap: 6 }}>{[['s', 'Baja'], ['m', 'Media'], ['l', 'Alta']].map(([k, l]) => <button key={k} type="button" style={seg(block.height === k)} onClick={() => onChange({ height: k })}>{l}</button>)}</div>
          </Field>
          <Field label="Texto" min={160}>
            <div style={{ display: 'flex', gap: 6 }}>{[['center', 'Centrado'], ['left', 'A la izquierda']].map(([k, l]) => <button key={k} type="button" style={seg(block.align === k)} onClick={() => onChange({ align: k })}>{l}</button>)}</div>
          </Field>
          <Field label={`Oscurecer la imagen: ${block.dim ?? 45} %`} min={200}>
            <input type="range" min={0} max={90} step={5} value={block.dim ?? 45} onChange={e => onChange({ dim: Number(e.target.value) })} style={{ width: '100%' }} />
          </Field>
        </div>
      );
    case 'heading':
      return <div style={row}>{titleField('Texto del título')}</div>;
    case 'text':
      return (
        <div style={row}>
          {titleField()}
          <Field label="Texto (markdown: **negrita**, listas, [[enlaces a páginas]] y <!-- … --> para lo que solo ves tú, como en Obsidian)" grow={1} min={260}>
            <textarea style={{ ...inputStyle, minHeight: 160, resize: 'vertical', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '13px', lineHeight: 1.55 }}
              value={block.content || ''} onChange={e => onChange({ content: e.target.value })} />
          </Field>
        </div>
      );
    case 'indexes':
      return <div style={row}>{titleField('Título', 'Páginas Índice')}</div>;
    case 'allPages':
      return <div style={row}>{titleField('Título', 'Todas las páginas')}</div>;
    case 'featured':
      return (
        <div style={row}>
          {titleField()}
          <PagePicker slugs={block.slugs || []} pages={ctx.pages} onChange={slugs => onChange({ slugs })} />
        </div>
      );
    case 'party':
      return (
        <div style={row}>
          {titleField()}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-3)', fontSize: 13.5, paddingBottom: 8 }}>
            <input type="checkbox" checked={Boolean(block.showDM)} onChange={e => onChange({ showDM: e.target.checked })} />
            Incluir tu personaje de DM (si tienes uno en tu perfil)
          </label>
        </div>
      );
    case 'recent':
      return (
        <div style={row}>
          {titleField()}
          <Field label={`Cuántas: ${block.count || 6}`} min={180}><input type="range" min={3} max={20} value={block.count || 6} onChange={e => onChange({ count: Number(e.target.value) })} style={{ width: '100%' }} /></Field>
        </div>
      );
    case 'world':
      return (
        <div style={row}>
          {titleField('Título (opcional, si no el nombre del mapa)')}
          <WorldPicker value={block.mapId} campaignId={ctx.campaign.id} onChange={mapId => onChange({ mapId })} />
        </div>
      );
    case 'quote':
      return (
        <div style={row}>
          {titleField()}
          <ListEditor items={block.quotes || []} max={100} empty={{ text: '', by: '' }} onChange={quotes => onChange({ quotes })}
            render={(q, set) => (<>
              <textarea style={{ ...inputStyle, flex: '3 1 240px', minHeight: 40, resize: 'vertical' }} placeholder="La frase" value={q.text} maxLength={600} onChange={e => set({ text: e.target.value })} />
              <Input style={{ flex: '1 1 140px' }} placeholder="Quién la dijo" value={q.by} maxLength={120} onChange={e => set({ by: e.target.value })} />
            </>)} />
        </div>
      );
    case 'links':
      return (
        <div style={row}>
          {titleField()}
          <ListEditor items={block.items || []} max={24} empty={{ label: '', href: '', emoji: '' }} onChange={items => onChange({ items })}
            render={(it, set) => (<>
              <Input style={{ flex: '0 0 56px', textAlign: 'center' }} placeholder="🎲" value={it.emoji} maxLength={8} onChange={e => set({ emoji: e.target.value })} />
              <Input style={{ flex: '1 1 140px' }} placeholder="Texto del botón" value={it.label} maxLength={60} onChange={e => set({ label: e.target.value })} />
              <Input style={{ flex: '2 1 200px' }} placeholder={`/c/${ctx.campaign.id}/fichas  o  https://…`} value={it.href} maxLength={500} onChange={e => set({ href: e.target.value })} />
            </>)} />
          <div style={{ color: 'var(--text-6)', fontSize: 12, flex: '1 1 100%' }}>
            Puedes copiar la dirección de cualquier página de Arcanum (desde «/c/…») o poner una web que empiece por https://.
          </div>
        </div>
      );
    case 'image':
      return (
        <div style={row}>
          {titleField()}
          <ImageField block={block} campaignId={ctx.campaign.id} onChange={onChange} />
          <Field label="Pie de foto (opcional)" grow={2}><Input value={block.caption || ''} maxLength={400} onChange={e => onChange({ caption: e.target.value })} /></Field>
          <Field label="Al pulsarla, ir a (opcional)"><Input value={block.href || ''} placeholder="/c/… o https://…" maxLength={500} onChange={e => onChange({ href: e.target.value })} /></Field>
        </div>
      );
    case 'countdown':
      return (
        <div style={row}>
          {titleField('¿Para qué?', 'Final del arco')}
          <Field label="Fecha" min={170}><Input type="date" value={(block.date || '').slice(0, 10)} onChange={e => onChange({ date: e.target.value })} /></Field>
          <Field label="Al llegar, mostrar"><Input value={block.done || ''} maxLength={160} onChange={e => onChange({ done: e.target.value })} /></Field>
        </div>
      );
    default:
      return <div style={{ color: 'var(--text-6)', fontSize: 13 }}>Este bloque no tiene opciones: se rellena solo.</div>;
  }
}

const VIS_LABEL = { all: '👥 Todos', dm: '🔒 Solo DM', players: '👤 Algunos' };

// ── Marco de un bloque en modo edición
export function EditFrame({ block, index, dnd, ctx, players, open, onToggle, onChange, onRemove, children }) {
  const info = BLOCK_TYPES[block.type] || { label: block.type, icon: '▫️' };
  return (
    <div ref={dnd.rowRef(index)} style={{
      border: `1.5px dashed ${open ? 'var(--accent)' : 'var(--border)'}`, borderRadius: '14px', padding: '8px',
      background: 'color-mix(in srgb, var(--bg-card) 40%, transparent)', ...dnd.rowStyle(index),
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', padding: '2px 4px 8px' }}>
        <DragHandle props={dnd.handleProps(index)} label={info.label} />
        <span style={{ color: 'var(--text-2)', fontWeight: 700, fontSize: '13.5px' }}>{info.icon} {info.label}</span>
        <span style={{ color: block.visibility === 'all' ? 'var(--text-6)' : '#fbbf24', fontSize: '12px' }}>
          {VIS_LABEL[block.visibility || 'all']}{block.visibility === 'players' ? `: ${(block.allowedUsers || []).join(', ') || 'nadie'}` : ''}
        </span>
        <span style={{ flex: 1 }} />
        <button type="button" style={{ ...iconBtn, ...(open ? { borderColor: 'var(--accent)', color: 'var(--text-1)' } : null) }} onClick={onToggle} aria-expanded={open}>
          ⚙️ {open ? 'Cerrar' : 'Opciones'}
        </button>
        <button type="button" style={{ ...iconBtn, color: '#f87171' }} onClick={onRemove} aria-label={`Quitar ${info.label}`}>🗑</button>
      </div>
      {open && (
        <div style={{ padding: '12px', margin: '0 2px 10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'linear-gradient(var(--bg-panel), var(--bg-panel)), #0d0b12', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <span style={small}>Quién lo ve</span>
            <Visibility block={block} players={players} onChange={onChange} />
          </div>
          <Settings block={block} ctx={ctx} onChange={onChange} />
        </div>
      )}
      <div style={{ opacity: block.visibility === 'all' ? 1 : 0.8 }}>{children}</div>
    </div>
  );
}

// ── Añadir un bloque
export function AddBlock({ blocks, onAdd }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} style={{
        width: '100%', padding: '14px', borderRadius: '14px', border: '1.5px dashed var(--border-input)', background: 'transparent',
        color: 'var(--text-3)', fontSize: '14px', fontWeight: 600, cursor: 'pointer',
      }}>＋ Añadir bloque</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Añadir bloque" width={620}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: '8px' }}>
          {Object.entries(BLOCK_TYPES).map(([type, info]) => {
            const taken = info.once && blocks.some(b => b.type === type);
            return (
              <button key={type} type="button" disabled={taken} onClick={() => { onAdd(newBlock(type)); setOpen(false); }} style={{
                textAlign: 'left', padding: '10px 12px', borderRadius: '10px', cursor: taken ? 'not-allowed' : 'pointer', opacity: taken ? 0.45 : 1,
                background: 'var(--bg-card)', border: '1px solid var(--border-card)', color: 'var(--text-1)',
              }}>
                <div style={{ fontWeight: 700, fontSize: '13.5px' }}>{info.icon} {info.label}</div>
                <div style={{ color: 'var(--text-5)', fontSize: '11.5px', marginTop: '3px', lineHeight: 1.4 }}>{taken ? 'Ya está en el inicio' : info.help}</div>
              </button>
            );
          })}
        </div>
      </Modal>
    </>
  );
}
