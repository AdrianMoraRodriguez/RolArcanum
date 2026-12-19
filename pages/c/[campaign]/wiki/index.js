// Inicio de la campaña: los bloques que haya elegido el DM (o el inicio de
// siempre). El DM lo cambia en la propia página con «Editar inicio».

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import CampaignShell from '../../../../components/CampaignShell';
import { PageRow } from '../../../../components/home/IndexBits';
import { BlockView, HOME_CSS, sectionTitle } from '../../../../components/home/HomeBlocks';
import { AddBlock, EditFrame } from '../../../../components/home/HomeEditor';
import { moveItem, useRowDrag } from '../../../../components/Reorder';
import { Button, ErrorText } from '../../../../components/ui';
import { api } from '../../../../lib/client';
import { DEFAULT_BLOCKS } from '../../../../lib/home';

function SearchResults({ ctx, searchTerm }) {
  const list = ctx.pages.filter(p => p.title.toLowerCase().includes(searchTerm.toLowerCase()));
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
        <h2 style={sectionTitle}>Resultados de búsqueda</h2>
        <span style={{ color: 'var(--text-6)', fontSize: '11px' }}>({list.length})</span>
      </div>
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '10px', overflow: 'hidden' }}>
        {list.length === 0
          ? <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-6)', fontSize: '14px' }}>No se encontraron páginas</div>
          : list.map((page, i) => <PageRow key={page.slug} page={page} campaignId={ctx.campaign.id} isLast={i === list.length - 1} />)}
      </div>
    </div>
  );
}

function EmptyWiki({ ctx }) {
  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '12px', padding: '40px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: '40px', marginBottom: '12px' }}>📜</div>
      <div style={{ color: 'var(--text-2)', fontSize: '16px', fontWeight: 600 }}>La wiki está vacía</div>
      <div style={{ color: 'var(--text-5)', fontSize: '13px', marginTop: '6px', lineHeight: 1.6 }}>
        {ctx.isDM
          ? <>Crea la primera página con <Link href={`/c/${encodeURIComponent(ctx.campaign.id)}/nueva`} style={{ color: 'var(--accent-2)' }}>＋ Página</Link>, o sincroniza tus notas de Obsidian.</>
          : 'El DM todavía no ha publicado nada.'}
      </div>
    </div>
  );
}

function WikiHome({ ctx, searchTerm }) {
  const base = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/home`;
  const [home, setHome] = useState(null);         // { custom, blocks }
  const [draft, setDraft] = useState(null);       // bloques mientras se edita
  const [openId, setOpenId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const canEdit = ctx.isDM && !ctx.viewAs;

  const load = useCallback(() => api(base, { redirectOn401: false })
    .then(setHome)
    .catch(() => setHome({ custom: false, blocks: DEFAULT_BLOCKS })), [base]);
  useEffect(() => { load(); }, [load]);

  const editing = Boolean(draft);
  const blocks = editing ? draft : home?.blocks || [];
  const players = ctx.members.filter(m => m.role === 'player').map(m => m.username);

  const update = (id, patch) => setDraft(d => d.map(b => (b.id === id ? { ...b, ...patch } : b)));
  const dnd = useRowDrag((from, to) => {
    if (to < 0 || to >= draft.length || to === from) return;
    setDraft(d => moveItem(d, from, to));
  });

  const startEdit = () => { setDraft((home?.blocks || DEFAULT_BLOCKS).map(b => ({ ...b }))); setOpenId(null); setError(null); };
  const cancel = () => { setDraft(null); setError(null); };
  const save = async () => {
    setSaving(true); setError(null);
    try {
      setHome(await api(base, { method: 'PUT', body: { blocks: draft } }));
      setDraft(null);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };
  const reset = async () => {
    if (!confirm('¿Volver al inicio de siempre? Se pierden los bloques que has puesto.')) return;
    setSaving(true); setError(null);
    try { setHome(await api(base, { method: 'DELETE' })); setDraft(null); }
    catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };
  const remove = id => {
    const b = draft.find(x => x.id === id);
    const hasContent = b && (b.content || b.image || b.slugs?.length || b.quotes?.some(q => q.text) || b.items?.some(i => i.label));
    if (hasContent && !confirm('¿Quitar este bloque y lo que tiene?')) return;
    setDraft(d => d.filter(x => x.id !== id));
  };

  if (searchTerm) {
    return <div style={{ padding: '32px 36px', maxWidth: '1100px' }}><SearchResults ctx={ctx} searchTerm={searchTerm} /></div>;
  }

  return (
    <div style={{ padding: 'clamp(18px, 3vw, 32px) clamp(14px, 3vw, 36px)', maxWidth: '1100px', paddingBottom: editing ? '110px' : undefined }}>
      <style>{HOME_CSS}</style>
      {canEdit && !editing && home && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
          <Button size="sm" onClick={startEdit} title="Elige qué sale en el inicio de la campaña y en qué orden">✏️ Editar inicio</Button>
        </div>
      )}
      {editing && (
        <div style={{ marginBottom: '14px', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--accent-dim)', background: 'color-mix(in srgb, var(--accent) 8%, transparent)', color: 'var(--text-3)', fontSize: '13px', lineHeight: 1.5 }}>
          Arrastra ⠿ para ordenar los bloques, ⚙️ para sus opciones y quién los ve, y ＋ para añadir más. Los jugadores no ven nada hasta que guardes.
        </div>
      )}

      {ctx.pages.length === 0 && !editing && <div style={{ marginBottom: '24px' }}><EmptyWiki ctx={ctx} /></div>}

      {!home ? null : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: editing ? '14px' : '28px' }}>
          {blocks.map((b, i) => (editing ? (
            <EditFrame key={b.id} block={b} index={i} dnd={dnd} ctx={ctx} players={players}
              open={openId === b.id} onToggle={() => setOpenId(o => (o === b.id ? null : b.id))}
              onChange={patch => update(b.id, patch)} onRemove={() => remove(b.id)}>
              <BlockView block={b} ctx={ctx} />
            </EditFrame>
          ) : (
            <section key={b.id} className="home-block"><BlockView block={b} ctx={ctx} /></section>
          )))}
          {editing && <AddBlock blocks={draft} onAdd={b => { setDraft(d => [...d, b]); setOpenId(b.id); }} />}
        </div>
      )}

      {editing && (
        <div style={{
          position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 50, padding: '12px clamp(12px, 3vw, 28px)',
          background: 'linear-gradient(var(--bg-panel), var(--bg-panel)), #0d0b12', borderTop: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'flex-end',
        }}>
          <div style={{ flex: '1 1 200px' }}><ErrorText>{error}</ErrorText></div>
          {home?.custom && <Button onClick={reset} disabled={saving}>↺ Inicio de siempre</Button>}
          <Button onClick={cancel} disabled={saving}>Cancelar</Button>
          <Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Guardando…' : '💾 Guardar inicio'}</Button>
        </div>
      )}
    </div>
  );
}

export default function WikiIndexPage() {
  const [searchTerm, setSearchTerm] = useState('');
  return (
    <CampaignShell searchTerm={searchTerm} onSearch={setSearchTerm}>
      {ctx => <WikiHome ctx={ctx} searchTerm={searchTerm} />}
    </CampaignShell>
  );
}
