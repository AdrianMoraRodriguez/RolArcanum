// Explorador de páginas (DM): la wiki como árbol de carpetas, con selección
// múltiple para enseñar, cambiar quién las ve, marcar spoilers, mover,
// descargar en .md o borrar varias a la vez.

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { strToU8, zip } from 'fflate';
import CampaignShell from '../../../components/CampaignShell';
import { Button, ErrorText, Input, Modal } from '../../../components/ui';
import { api } from '../../../lib/client';
import { wikiHref } from '../../../lib/wiki';
import { pageMarkdown } from '../../../lib/backup';

const VIS = { all: ['Todos', '#86efac'], dm: ['Solo DM', '#c4b5fd'], players: ['Algunos', '#fcd34d'] };
const seg = on => ({
  padding: '6px 11px', borderRadius: '8px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
  border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`, background: on ? 'color-mix(in srgb, var(--accent) 18%, transparent)' : 'transparent',
  color: on ? 'var(--text-1)' : 'var(--text-4)',
});
const bar = { display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' };

// Árbol de carpetas a partir de las rutas. Una página puede ser a la vez
// carpeta (si hay páginas debajo de su ruta).
function buildTree(pages) {
  const root = { name: '', path: '', children: new Map(), page: null };
  for (const p of pages) {
    let node = root;
    const parts = p.slug.split('/');
    parts.forEach((part, i) => {
      const path = parts.slice(0, i + 1).join('/');
      if (!node.children.has(part)) node.children.set(part, { name: part, path, children: new Map(), page: null });
      node = node.children.get(part);
    });
    node.page = p;
  }
  return root;
}
const childrenOf = node => [...node.children.values()].sort((a, b) => (b.children.size > 0) - (a.children.size > 0) || a.name.localeCompare(b.name, 'es'));
function slugsUnder(node) {
  const out = [];
  const walk = n => { if (n.page) out.push(n.page.slug); n.children.forEach(walk); };
  walk(node);
  return out;
}
function matches(node, q) {
  if (!q) return true;
  if ((node.page?.title || node.name).toLowerCase().includes(q) || node.path.toLowerCase().includes(q)) return true;
  return [...node.children.values()].some(c => matches(c, q));
}

function Check({ state, onChange, label }) {
  return (
    <input type="checkbox" aria-label={label} checked={state === 'all'} ref={el => { if (el) el.indeterminate = state === 'some'; }}
      onChange={onChange} style={{ width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--accent)', flexShrink: 0 }} />
  );
}

function TreeRow({ node, depth, ctx, selected, toggle, open, setOpen, q }) {
  const isFolder = node.children.size > 0;
  const all = useMemo(() => slugsUnder(node), [node]);
  const n = all.filter(s => selected.has(s)).length;
  const state = n === 0 ? 'none' : n === all.length ? 'all' : 'some';
  const expanded = q ? true : open.has(node.path);
  const p = node.page;
  if (!matches(node, q)) return null;
  return (
    <>
      <div className="tree-row" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: `6px 10px 6px ${10 + depth * 20}px`, borderTop: '1px solid var(--border-card)', background: state === 'all' ? 'color-mix(in srgb, var(--accent) 9%, transparent)' : undefined }}>
        <button type="button" onClick={() => isFolder && setOpen(o => { const x = new Set(o); if (x.has(node.path)) x.delete(node.path); else x.add(node.path); return x; })}
          aria-label={isFolder ? (expanded ? 'Cerrar carpeta' : 'Abrir carpeta') : undefined} aria-expanded={isFolder ? expanded : undefined}
          style={{ width: 20, height: 20, background: 'none', border: 'none', color: 'var(--text-5)', cursor: isFolder ? 'pointer' : 'default', fontSize: 11, transform: expanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.12s', visibility: isFolder ? 'visible' : 'hidden', flexShrink: 0 }}>▶</button>
        <Check state={state} label={`Elegir ${p?.title || node.name}`} onChange={() => toggle(all, state !== 'all')} />
        <span style={{ fontSize: 15, flexShrink: 0 }}>{isFolder ? (expanded ? '📂' : '📁') : p?.kind === 'enemy' ? '👹' : '📄'}</span>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: '8px', overflow: 'hidden' }}>
          {p ? (
            <Link href={wikiHref(ctx.campaign.id, p.slug)} style={{ color: 'var(--text-1)', textDecoration: 'none', fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.title}</Link>
          ) : (
            <span style={{ color: 'var(--text-2)', fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap' }}>{node.name}</span>
          )}
          {isFolder && <span style={{ color: 'var(--text-6)', fontSize: 12, whiteSpace: 'nowrap' }}>{all.length} {all.length === 1 ? 'página' : 'páginas'}</span>}
        </div>
        {p && (
          <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexShrink: 0 }} className="tree-badges">
            {p.source === 'obsidian' && <span title="Viene de Obsidian" style={{ fontSize: 12, opacity: 0.7 }}>🗒️</span>}
            {p.spoilers && <span style={{ fontSize: 10.5, fontWeight: 700, color: '#f59e0b', border: '1px solid rgba(245,158,11,0.35)', borderRadius: 4, padding: '1px 5px' }}>Spoilers</span>}
            {p.is_index && <span style={{ fontSize: 10.5, color: 'var(--text-5)', border: '1px solid var(--border)', borderRadius: 4, padding: '1px 5px' }}>Índice</span>}
            <span title={p.visibility === 'players' ? (p.allowed_users || []).join(', ') : undefined}
              style={{ fontSize: 10.5, fontWeight: 700, color: VIS[p.visibility]?.[1], border: `1px solid ${VIS[p.visibility]?.[1]}55`, borderRadius: 4, padding: '1px 6px', whiteSpace: 'nowrap' }}>
              {VIS[p.visibility]?.[0] || p.visibility}{p.visibility === 'players' && p.allowed_users?.length ? `: ${p.allowed_users.length}` : ''}
            </span>
          </div>
        )}
      </div>
      {isFolder && expanded && childrenOf(node).map(c => (
        <TreeRow key={c.path} node={c} depth={depth + 1} ctx={ctx} selected={selected} toggle={toggle} open={open} setOpen={setOpen} q={q} />
      ))}
    </>
  );
}

// ── Ventanas de cada operación
function ShowModal({ ctx, slugs, onClose, onDone }) {
  const players = ctx.members.filter(m => m.role === 'player').map(m => m.username);
  const [to, setTo] = useState('all');
  const [some, setSome] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const send = async () => {
    setBusy(true); setError(null);
    try {
      for (const slug of slugs) {
        await api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/show`, { method: 'POST', body: { kind: 'page', slug, to: to === 'all' ? 'all' : some } });
      }
      onDone(`Enseñadas ${slugs.length} ${slugs.length === 1 ? 'página' : 'páginas'}`);
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`Enseñar ${slugs.length} ${slugs.length === 1 ? 'página' : 'páginas'}`} width={460}>
      <p style={{ color: 'var(--text-4)', fontSize: 13.5, margin: '0 0 12px', lineHeight: 1.5 }}>Les aparecerán al momento. Las que estén ocultas quedan reveladas para quien las reciba.</p>
      <div style={bar}>
        <button type="button" style={seg(to === 'all')} onClick={() => setTo('all')}>👥 A todos</button>
        <button type="button" style={seg(to === 'some')} onClick={() => setTo('some')}>👤 A algunos</button>
      </div>
      {to === 'some' && (
        <div style={{ ...bar, marginTop: 10 }}>
          {players.map(p => <button key={p} type="button" style={seg(some.includes(p))} onClick={() => setSome(s => (s.includes(p) ? s.filter(x => x !== p) : [...s, p]))}>{some.includes(p) ? '✓ ' : ''}{p}</button>)}
        </div>
      )}
      <ErrorText>{error}</ErrorText>
      <div style={{ ...bar, justifyContent: 'flex-end', marginTop: 16 }}>
        <Button onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button variant="primary" onClick={send} disabled={busy || (to === 'some' && !some.length)}>{busy ? 'Enseñando…' : '📣 Enseñar'}</Button>
      </div>
    </Modal>
  );
}

function VisibilityModal({ ctx, slugs, onClose, onDone }) {
  const players = ctx.members.filter(m => m.role === 'player').map(m => m.username);
  const [vis, setVis] = useState('all');
  const [some, setSome] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async () => {
    setBusy(true); setError(null);
    try {
      await api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/pages-bulk`, { method: 'POST', body: { action: 'visibility', slugs, visibility: vis, allowedUsers: some } });
      onDone('Visibilidad cambiada');
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`¿Quién ve estas ${slugs.length} páginas?`} width={460}>
      <div style={bar}>
        <button type="button" style={seg(vis === 'all')} onClick={() => setVis('all')}>👥 Todos</button>
        <button type="button" style={seg(vis === 'dm')} onClick={() => setVis('dm')}>🔒 Solo DM (ocultas)</button>
        <button type="button" style={seg(vis === 'players')} onClick={() => setVis('players')}>👤 Jugadores concretos</button>
      </div>
      {vis === 'players' && (
        <div style={{ ...bar, marginTop: 10 }}>
          {players.map(p => <button key={p} type="button" style={seg(some.includes(p))} onClick={() => setSome(s => (s.includes(p) ? s.filter(x => x !== p) : [...s, p]))}>{some.includes(p) ? '✓ ' : ''}{p}</button>)}
        </div>
      )}
      <ErrorText>{error}</ErrorText>
      <div style={{ ...bar, justifyContent: 'flex-end', marginTop: 16 }}>
        <Button onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button variant="primary" onClick={save} disabled={busy || (vis === 'players' && !some.length)}>{busy ? 'Guardando…' : 'Guardar'}</Button>
      </div>
    </Modal>
  );
}

function MoveModal({ ctx, slugs, folders, onClose, onDone }) {
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const fromObsidian = ctx.pages.filter(p => slugs.includes(p.slug) && p.source === 'obsidian').length;
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/pages-bulk`, { method: 'POST', body: { action: 'move', slugs, to } });
      onDone(`Movidas ${r.moved}${r.skipped?.length ? ` · ${r.skipped.length} no se pudieron mover (${r.skipped.map(s => `${s.slug}: ${s.reason}`).join('; ')})` : ''}`);
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`Mover ${slugs.length} ${slugs.length === 1 ? 'página' : 'páginas'}`} width={500}>
      <label style={{ display: 'block', color: 'var(--text-5)', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Carpeta de destino (vacío = la raíz)</label>
      <Input list="explorador-carpetas" value={to} onChange={e => setTo(e.target.value)} placeholder="Caminapiedras/Personajes" autoFocus />
      <datalist id="explorador-carpetas">{folders.map(f => <option key={f} value={f} />)}</datalist>
      <p style={{ color: 'var(--text-5)', fontSize: 12.5, lineHeight: 1.5, margin: '10px 0 0' }}>
        Se conservan las subcarpetas de lo que muevas. Los enlaces escritos con la ruta completa, las chinchetas del mapa, las sesiones y los favoritos se actualizan solos.
      </p>
      {fromObsidian > 0 && (
        <p style={{ color: '#fcd34d', fontSize: 12.5, lineHeight: 1.5, margin: '8px 0 0' }}>
          ⚠️ {fromObsidian} {fromObsidian === 1 ? 'viene' : 'vienen'} de Obsidian: muévelas también en el vault, o la próxima sincronización las volverá a crear en su sitio de antes.
        </p>
      )}
      <ErrorText>{error}</ErrorText>
      <div style={{ ...bar, justifyContent: 'flex-end', marginTop: 16 }}>
        <Button onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button variant="primary" onClick={save} disabled={busy}>{busy ? 'Moviendo…' : '📁 Mover'}</Button>
      </div>
    </Modal>
  );
}

async function downloadMd(campaign, slugs) {
  const { pages } = await api(`/api/campaigns/${encodeURIComponent(campaign.id)}/pages-bulk`, { method: 'POST', body: { action: 'export', slugs } });
  const files = {};
  for (const p of pages) files[`${p.slug}.md`.split('/').map(s => s.replace(/[<>:"\\|*\u0000-\u001f]/g, '_')).join('/')] = strToU8(pageMarkdown(p));
  const data = await new Promise((resolve, reject) => zip(files, { level: 6 }, (err, d) => (err ? reject(err) : resolve(d))));
  const url = URL.createObjectURL(new Blob([data], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${campaign.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'paginas'} - ${pages.length} paginas.zip`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function Explorer({ ctx }) {
  const [selected, setSelected] = useState(() => new Set());
  const [open, setOpen] = useState(() => new Set());
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const tree = useMemo(() => buildTree(ctx.pages), [ctx.pages]);
  const folders = useMemo(() => {
    const out = new Set();
    ctx.pages.forEach(p => { const parts = p.slug.split('/'); for (let i = 1; i < parts.length; i++) out.add(parts.slice(0, i).join('/')); });
    return [...out].sort();
  }, [ctx.pages]);
  // Al quitar páginas (borradas o movidas) se quitan de la selección.
  useEffect(() => {
    const exist = new Set(ctx.pages.map(p => p.slug));
    setSelected(s => new Set([...s].filter(x => exist.has(x))));
  }, [ctx.pages]);

  const toggle = (slugs, on) => setSelected(s => { const n = new Set(s); slugs.forEach(x => (on ? n.add(x) : n.delete(x))); return n; });
  const list = [...selected];
  const done = async msg => {
    setModal(null); setNotice(msg); setBusy(false);
    await ctx.reload({ info: false });
    setTimeout(() => setNotice(null), 6000);
  };
  const run = async (body, msg) => {
    setBusy(true); setError(null);
    try { await api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/pages-bulk`, { method: 'POST', body: { ...body, slugs: list } }); await done(msg); }
    catch (err) { setError(err.message); setBusy(false); }
  };
  const del = () => {
    if (!confirm(`¿Borrar ${list.length} ${list.length === 1 ? 'página' : 'páginas'}? No se puede deshacer.`)) return;
    run({ action: 'delete' }, `Borradas ${list.length}`);
  };
  const anySpoiler = ctx.pages.some(p => selected.has(p.slug) && p.spoilers);
  const allExpanded = open.size >= folders.length;

  return (
    <div style={{ padding: 'clamp(16px, 3vw, 32px) clamp(12px, 3vw, 36px)', maxWidth: 1100, paddingBottom: list.length ? 120 : undefined }}>
      <style>{`.tree-row:hover { background: var(--bg-hover); } @media (max-width: 620px) { .tree-badges { display: none !important; } }`}</style>
      <h1 style={{ color: 'var(--text-1)', fontSize: 22, margin: '0 0 4px' }}>🗂️ Explorador de páginas</h1>
      <p style={{ color: 'var(--text-5)', fontSize: 13.5, margin: '0 0 16px' }}>
        {ctx.pages.length} páginas. Marca páginas o carpetas enteras y elige qué hacer con ellas abajo.
      </p>
      <div style={{ ...bar, marginBottom: 12 }}>
        <Input value={q} onChange={e => setQ(e.target.value.toLowerCase())} placeholder="Filtrar por nombre o ruta…" style={{ flex: '1 1 240px', maxWidth: 420 }} />
        <Button size="sm" onClick={() => setOpen(allExpanded ? new Set() : new Set(folders))}>{allExpanded ? 'Cerrar todo' : 'Abrir todo'}</Button>
        <Button size="sm" onClick={() => toggle(ctx.pages.map(p => p.slug), list.length !== ctx.pages.length)}>{list.length === ctx.pages.length ? 'Quitar selección' : 'Elegir todas'}</Button>
      </div>
      {notice && <div role="status" style={{ margin: '0 0 12px', padding: '9px 13px', borderRadius: 10, background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', color: '#86efac', fontSize: 13.5 }}>✓ {notice}</div>}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: 12, overflow: 'hidden' }}>
        {childrenOf(tree).map(c => <TreeRow key={c.path} node={c} depth={0} ctx={ctx} selected={selected} toggle={toggle} open={open} setOpen={setOpen} q={q} />)}
        {ctx.pages.length === 0 && <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-6)' }}>No hay páginas.</div>}
      </div>

      {list.length > 0 && (
        <div style={{
          position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 50, padding: '10px 92px 10px clamp(10px, 3vw, 24px)',
          background: 'linear-gradient(var(--bg-panel), var(--bg-panel)), #0d0b12', borderTop: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
        }}>
          <strong style={{ color: 'var(--text-1)', fontSize: 14, marginRight: 4 }}>{list.length} {list.length === 1 ? 'elegida' : 'elegidas'}</strong>
          <Button size="sm" onClick={() => setModal('show')} disabled={busy}>📣 Enseñar</Button>
          <Button size="sm" onClick={() => setModal('vis')} disabled={busy}>👁️ Quién las ve</Button>
          <Button size="sm" onClick={() => run({ action: 'spoilers', value: !anySpoiler }, anySpoiler ? 'Spoilers quitados' : 'Marcadas con spoilers')} disabled={busy}>{anySpoiler ? '⚠️ Quitar spoilers' : '⚠️ Marcar spoilers'}</Button>
          <Button size="sm" onClick={() => setModal('move')} disabled={busy}>📁 Mover</Button>
          <Button size="sm" onClick={async () => { setBusy(true); setError(null); try { await downloadMd(ctx.campaign, list); } catch (err) { setError(err.message); } setBusy(false); }} disabled={busy}>⬇️ Descargar .md</Button>
          <Button size="sm" variant="danger" onClick={del} disabled={busy}>🗑 Borrar</Button>
          <span style={{ flex: 1 }} />
          <ErrorText>{error}</ErrorText>
          <Button size="sm" onClick={() => setSelected(new Set())}>✕</Button>
        </div>
      )}
      {modal === 'show' && <ShowModal ctx={ctx} slugs={list} onClose={() => setModal(null)} onDone={done} />}
      {modal === 'vis' && <VisibilityModal ctx={ctx} slugs={list} onClose={() => setModal(null)} onDone={done} />}
      {modal === 'move' && <MoveModal ctx={ctx} slugs={list} folders={folders} onClose={() => setModal(null)} onDone={done} />}
    </div>
  );
}

export default function ExploradorPage() {
  return <CampaignShell requireDM>{ctx => <Explorer ctx={ctx} />}</CampaignShell>;
}
