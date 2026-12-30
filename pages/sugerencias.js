// Buzón de sugerencias. El desarrollador ve todas y las gestiona (estado y
// respuesta, que le llega al autor); el resto ve las suyas.

import { useCallback, useEffect, useState } from 'react';
import AppHeader from '../components/AppHeader';
import SuggestionModal from '../components/SuggestionModal';
import { refreshUpdates } from '../components/WhatsNew';
import { Button, Card, ErrorText, Loading, font } from '../components/ui';
import { api } from '../lib/client';

const KINDS = { idea: '💡 Idea', bug: '🐞 Fallo', otro: '💬 Otra cosa' };
const STATUSES = [['nueva', 'Nueva', '#f59e0b'], ['vista', 'Vista', '#94a3b8'], ['planeada', 'Planeada', '#60a5fa'], ['hecha', 'Hecha', '#22c55e'], ['descartada', 'Descartada', '#ef4444']];
const statusOf = k => STATUSES.find(s => s[0] === k) || STATUSES[0];

function when(iso) {
  return new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function Item({ s, isDev, onChange, onDelete }) {
  const [reply, setReply] = useState(s.reply || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [, label, color] = statusOf(s.status);
  const act = async body => {
    setBusy(true); setError(null);
    try { onChange((await api('/api/suggestions', { method: 'PATCH', body: { id: s.id, ...body } })).item); } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const highlight = typeof window !== 'undefined' && window.location.hash === `#${s.id}`;
  return (
    <Card>
      <div id={s.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap', scrollMarginTop: 80, outline: highlight ? '2px solid var(--accent)' : 'none', outlineOffset: 10, borderRadius: 4 }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
            <span style={{ fontSize: 12, color: 'var(--text-5)' }}>{KINDS[s.kind]}</span>
            <span style={{ fontSize: 11.5, fontWeight: 700, color, border: `1px solid ${color}`, borderRadius: 99, padding: '1px 8px' }}>{label}</span>
            <span style={{ fontSize: 12, color: 'var(--text-6)' }}>{isDev ? <><strong style={{ color: 'var(--text-3)' }}>{s.username}</strong> · </> : ''}{when(s.created_at)}</span>
          </div>
          <h3 style={{ color: 'var(--text-1)', fontSize: 16, margin: '0 0 4px' }}>{s.title}</h3>
          {s.body && <p style={{ color: 'var(--text-3)', fontSize: 14, margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{s.body}</p>}
          {isDev && (s.page || s.user_agent) && (
            <div style={{ color: 'var(--text-6)', fontSize: 11.5, marginTop: 8, wordBreak: 'break-all' }}>
              {s.page && <>📍 <a href={s.page} style={{ color: 'var(--text-5)' }}>{s.page}</a>{s.campaign_id ? ` · ${s.campaign_id}` : ''}<br /></>}
              {s.user_agent && <>🖥️ {s.user_agent}</>}
            </div>
          )}
          {!isDev && s.reply && (
            <div style={{ marginTop: 10, padding: '9px 12px', borderRadius: 10, background: 'color-mix(in srgb, var(--accent) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)', color: 'var(--text-2)', fontSize: 13.5, whiteSpace: 'pre-wrap' }}>
              <strong style={{ color: 'var(--accent-2)' }}>Respuesta:</strong> {s.reply}
            </div>
          )}
        </div>
        {(isDev || s.status === 'nueva') && (
          <Button size="sm" variant="ghost" onClick={() => { if (confirm('¿Borrar esta sugerencia?')) onDelete(s.id); }}>🗑</Button>
        )}
      </div>
      {isDev && (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {STATUSES.map(([k, l, c]) => (
              <button key={k} type="button" disabled={busy} onClick={() => act({ status: k })} aria-pressed={s.status === k} style={{
                padding: '4px 10px', borderRadius: 99, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                border: `1px solid ${s.status === k ? c : 'var(--border)'}`, background: s.status === k ? `${c}22` : 'transparent', color: s.status === k ? c : 'var(--text-4)',
              }}>{l}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <textarea value={reply} onChange={e => setReply(e.target.value)} rows={2} maxLength={2000} placeholder={`Responder a ${s.username} (le llega un aviso)`}
              style={{ flex: 1, background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: 8, padding: '8px 10px', color: 'var(--text-1)', fontSize: 13.5, fontFamily: 'inherit', resize: 'vertical', outline: 'none' }} />
            <Button size="sm" variant="primary" disabled={busy || reply.trim() === (s.reply || '')} onClick={() => act({ reply })}>Responder</Button>
          </div>
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </Card>
  );
}

export default function SuggestionsPage() {
  const [me, setMe] = useState(null);
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('');
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState(null);
  const load = useCallback(() => api(`/api/suggestions${filter ? `?status=${filter}` : ''}`).then(setData).catch(err => setError(err.message)), [filter]);
  useEffect(() => { api('/api/me').then(setMe).catch(() => {}); }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const id = typeof window !== 'undefined' && window.location.hash.slice(1);
    if (id && data) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [data]);

  if (!me || !data) return error ? <div style={{ padding: 40, fontFamily: font }}><ErrorText>{error}</ErrorText></div> : <Loading />;
  const isDev = data.isDev;
  const total = data.counts ? Object.values(data.counts).reduce((a, b) => a + b, 0) : data.items.length;
  const chip = on => ({
    padding: '6px 12px', borderRadius: 99, fontSize: 13, fontWeight: 600, cursor: 'pointer',
    border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`, background: on ? 'color-mix(in srgb, var(--accent) 15%, transparent)' : 'transparent', color: 'var(--text-2)',
  });
  return (
    <div style={{ minHeight: '100vh', fontFamily: font }}>
      <AppHeader username={me.username} avatarUrl={me.avatarUrl} title={isDev ? 'Buzón de sugerencias' : 'Mis sugerencias'} />
      <main style={{ maxWidth: '780px', margin: '0 auto', padding: '36px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h1 style={{ color: 'var(--text-1)', fontSize: '26px', fontWeight: 700, margin: 0, flex: 1 }}>{isDev ? '📬 Buzón de sugerencias' : '💡 Mis sugerencias'}</h1>
          <Button variant="primary" onClick={() => setWriting(true)}>＋ Nueva sugerencia</Button>
        </div>
        {isDev && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" style={chip(!filter)} onClick={() => setFilter('')}>Todas · {total}</button>
            {STATUSES.map(([k, l]) => <button key={k} type="button" style={chip(filter === k)} onClick={() => setFilter(k)}>{l} · {data.counts?.[k] || 0}</button>)}
          </div>
        )}
        <ErrorText>{error}</ErrorText>
        {data.items.length === 0 && (
          <Card><div style={{ textAlign: 'center', color: 'var(--text-5)', padding: 20 }}>{isDev ? 'No hay sugerencias aquí.' : 'Aún no has enviado ninguna. ¡Cuéntanos lo que se te ocurra!'}</div></Card>
        )}
        {data.items.map(s => (
          <Item key={s.id} s={s} isDev={isDev}
            onChange={next => { setData(d => ({ ...d, items: d.items.map(x => (x.id === next.id ? next : x)) })); refreshUpdates(); if (isDev) load(); }}
            onDelete={async id => { try { await api(`/api/suggestions?id=${id}`, { method: 'DELETE' }); load(); refreshUpdates(); } catch (err) { setError(err.message); } }} />
        ))}
      </main>
      {writing && <SuggestionModal onClose={() => { setWriting(false); load(); }} />}
    </div>
  );
}
