// Compañeros de un personaje (familiares, mascotas, monturas, invocaciones…),
// dentro de su ficha. Cada uno tiene su ficha con la plantilla de compañero
// de la campaña, retrato y estados. Los editan el dueño y el DM.

import { useEffect, useRef, useState } from 'react';
import ImagePicker from '../ImagePicker';
import SheetView from './SheetView';
import { Avatar, Button, ErrorText, Input } from '../ui';
import { api } from '../../lib/client';
import { sheetSummaryItems, withDefaults } from '../../lib/sheetTemplates';
import { COMPANION_KINDS, hpField } from '../../lib/companionTemplates';
import { CONDITIONS } from '../combat/Enemies';
import { SHEET_CROP } from '../../lib/cropPresets';

const card = {
  background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '14px', overflow: 'hidden',
};

function Conditions({ value, canEdit, onChange }) {
  const [text, setText] = useState('');
  const add = () => {
    const v = text.trim();
    if (!v || value.includes(v)) { setText(''); return; }
    onChange([...value, v]);
    setText('');
  };
  if (!canEdit && !value.length) return null;
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      <span style={{ color: 'var(--text-5)', fontSize: 12, fontWeight: 600 }}>Estados:</span>
      {value.map(c => (
        <span key={c} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 9px', borderRadius: 99, fontSize: 12, fontWeight: 600, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', color: '#fca5a5' }}>
          {c}
          {canEdit && <button type="button" aria-label={`Quitar ${c}`} onClick={() => onChange(value.filter(x => x !== c))} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0, fontSize: 12 }}>✕</button>}
        </span>
      ))}
      {canEdit && (
        <input list="arcanum-companion-conditions" value={text} onChange={e => setText(e.target.value)} placeholder="＋ estado"
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} onBlur={add} aria-label="Añadir estado"
          style={{ width: 110, background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: 99, padding: '3px 10px', color: 'var(--text-1)', fontSize: 12, outline: 'none' }} />
      )}
    </div>
  );
}

function HpBar({ hp, value }) {
  if (!hp) return null;
  const cur = Number(value?.current) || 0, max = Number(value?.max) || 0;
  const pct = max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
  const color = pct > 50 ? '#22c55e' : pct > 25 ? '#f59e0b' : '#ef4444';
  return (
    <div style={{ minWidth: 120, flex: '0 1 180px' }} title={`${hp.label}: ${cur}/${max}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-5)', marginBottom: 3 }}>
        <span>{hp.label}</span><strong style={{ color: 'var(--text-2)' }}>{cur}/{max}</strong>
      </div>
      <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, transition: 'width 0.2s' }} />
      </div>
    </div>
  );
}

function CompanionCard({ ctx, c, template, isDM, open, onToggle, onSaved, onDeleted }) {
  const base = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/companions/${c.id}`;
  const [data, setData] = useState(() => withDefaults(template, c.data));
  const [draft, setDraft] = useState(null);   // { name, kind, data }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const pending = useRef({});
  const timer = useRef(null);
  const hp = hpField(template);

  useEffect(() => { setData(withDefaults(template, c.data)); }, [c.data, template]);
  useEffect(() => () => {
    if (Object.keys(pending.current).length) api(base, { method: 'PATCH', body: { data: pending.current } }).catch(() => {});
  }, [base]);

  const patch = async body => {
    setError(null);
    try { const r = await api(base, { method: 'PATCH', body }); onSaved(r.companion); return r.companion; }
    catch (err) { setError(err.message); return null; }
  };
  const onQuick = (fid, v) => {
    setData(d => ({ ...d, [fid]: v }));
    pending.current[fid] = v;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { const p = pending.current; pending.current = {}; patch({ data: p }); }, 500);
  };
  const save = async () => {
    setBusy(true);
    const changed = {};
    for (const [k, v] of Object.entries(draft.data)) if (JSON.stringify(v) !== JSON.stringify(data[k])) changed[k] = v;
    const body = { data: changed };
    if (draft.name !== c.name) body.name = draft.name;
    if (draft.kind !== c.kind) body.kind = draft.kind;
    const ok = await patch(body);
    setBusy(false);
    if (ok) setDraft(null);
  };
  const remove = async () => {
    if (!confirm(`¿Borrar a ${c.name}? También sale del combate. No se puede deshacer.`)) return;
    try { await api(base, { method: 'DELETE' }); onDeleted(c.id); } catch (err) { setError(err.message); }
  };

  const summary = sheetSummaryItems(template, data).filter(s => !hp || s.label !== hp.label);
  const editing = Boolean(draft);

  return (
    <div style={{ ...card, borderColor: open ? 'var(--accent)' : 'var(--border-card)' }} data-companion={c.id}>
      <button type="button" onClick={onToggle} aria-expanded={open}
        style={{ all: 'unset', boxSizing: 'border-box', width: '100%', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', flexWrap: 'wrap' }}>
        <Avatar name={c.name} url={c.imageUrl} size={52} square ring />
        <div style={{ flex: '1 1 160px', minWidth: 0 }}>
          <div style={{ color: 'var(--text-1)', fontWeight: 700, fontSize: 15.5 }}>{c.name}</div>
          <div style={{ color: 'var(--text-5)', fontSize: 12.5, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {c.kind && <span>{c.kind}</span>}
            {summary.filter(s => s.short).map(s => <span key={s.label}>{s.label} <strong style={{ color: 'var(--text-3)' }}>{s.value}</strong></span>)}
            {c.conditions.length > 0 && <span style={{ color: '#fca5a5' }}>⚠️ {c.conditions.join(', ')}</span>}
          </div>
        </div>
        <HpBar hp={hp} value={data[hp?.id]} />
        <span style={{ color: 'var(--text-6)', fontSize: 13 }}>{open ? '▾' : '▸'}</span>
      </button>

      {open && (
        <div style={{ padding: '4px 14px 14px', display: 'flex', flexDirection: 'column', gap: 12, borderTop: '1px solid var(--border-card)' }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', paddingTop: 10 }}>
            {editing ? (
              <>
                <ImagePicker url={c.imageUrl} name={draft.name || c.name} uploadUrl={`${base}/image`} onDone={async () => { const r = await api(base); onSaved(r.companion); }} size={72} square label="Cambiar retrato" crop={SHEET_CROP} />
                <div style={{ display: 'flex', gap: 8, flex: '1 1 260px', flexWrap: 'wrap' }}>
                  <Input value={draft.name} onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} maxLength={80} placeholder="Nombre" aria-label="Nombre del compañero" style={{ flex: '1 1 160px' }} />
                  <Input value={draft.kind} onChange={e => setDraft(d => ({ ...d, kind: e.target.value }))} maxLength={40} list="arcanum-companion-kinds" placeholder="Familiar, montura…" aria-label="Tipo" style={{ flex: '1 1 140px' }} />
                </div>
              </>
            ) : (
              <Conditions value={c.conditions} canEdit onChange={v => patch({ conditions: v })} />
            )}
            <span style={{ flex: 1 }} />
            {editing ? (
              <>
                <Button variant="primary" onClick={save} disabled={busy || !draft.name.trim()}>{busy ? 'Guardando…' : '💾 Guardar'}</Button>
                <Button variant="ghost" onClick={() => setDraft(null)} disabled={busy}>Cancelar</Button>
              </>
            ) : (
              <>
                <Button onClick={() => setDraft({ name: c.name, kind: c.kind, data: JSON.parse(JSON.stringify(data)) })}>✏️ Editar</Button>
                <Button variant="danger" onClick={remove}>Borrar</Button>
              </>
            )}
          </div>
          <ErrorText>{error}</ErrorText>
          <SheetView template={template} data={editing ? draft.data : data} editMode={editing} canEditSheet isDM={isDM}
            onChange={(fid, v) => setDraft(d => ({ ...d, data: { ...d.data, [fid]: v } }))} onQuick={onQuick} />
        </div>
      )}
    </div>
  );
}

export default function Companions({ ctx, sheetId, ownerName }) {
  const template = ctx.campaign.companionTemplate;
  const url = `/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/sheets/${sheetId}/companions`;
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    api(url).then(d => setList(d.companions)).catch(err => { setList([]); setError(err.message); });
  }, [url]);

  const create = async e => {
    e.preventDefault();
    setError(null);
    try {
      const { companion } = await api(url, { method: 'POST', body: { name, kind } });
      setList(l => [...l, companion]);
      setOpen(companion.id);
      setName(''); setKind(''); setAdding(false);
    } catch (err) { setError(err.message); }
  };

  if (!template) return null;
  return (
    <section style={{ marginTop: 24 }} id="companeros">
      <datalist id="arcanum-companion-kinds">{COMPANION_KINDS.map(k => <option key={k} value={k} />)}</datalist>
      <datalist id="arcanum-companion-conditions">{CONDITIONS.map(k => <option key={k} value={k} />)}</datalist>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
        <h2 style={{ color: 'var(--text-1)', fontSize: 18, fontWeight: 700, margin: 0, flex: 1 }}>🐾 Compañeros</h2>
        {!adding && <Button size="sm" onClick={() => setAdding(true)}>＋ Añadir compañero</Button>}
      </div>
      {adding && (
        <form onSubmit={create} style={{ ...card, padding: 12, display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <Input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={80} placeholder="Nombre (p. ej. Ceniza)" aria-label="Nombre del compañero nuevo" style={{ flex: '2 1 180px' }} />
          <Input value={kind} onChange={e => setKind(e.target.value)} maxLength={40} list="arcanum-companion-kinds" placeholder="Familiar, mascota, montura…" aria-label="Tipo del compañero nuevo" style={{ flex: '1 1 160px' }} />
          <Button type="submit" variant="primary" disabled={!name.trim()}>Crear</Button>
          <Button type="button" variant="ghost" onClick={() => setAdding(false)}>Cancelar</Button>
        </form>
      )}
      <ErrorText>{error}</ErrorText>
      {list === null ? (
        <div style={{ color: 'var(--text-6)', fontSize: 13 }}>Cargando…</div>
      ) : list.length === 0 && !adding ? (
        <div style={{ color: 'var(--text-6)', fontSize: 13 }}>{ownerName} no tiene familiares, mascotas ni monturas. Añádelos aquí: tienen su propia ficha y pueden ir al combate.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {list.map(c => (
            <CompanionCard key={c.id} ctx={ctx} c={c} template={template} isDM={ctx.isDM} open={open === c.id}
              onToggle={() => setOpen(o => (o === c.id ? null : c.id))}
              onSaved={next => setList(l => l.map(x => (x.id === next.id ? next : x)))}
              onDeleted={id => { setList(l => l.filter(x => x.id !== id)); setOpen(null); }} />
          ))}
        </div>
      )}
    </section>
  );
}
