// Enviar una sugerencia al desarrollador (desde el menú de usuario).

import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState } from 'react';
import { Button, ErrorText, Input, Label, Modal } from './ui';
import { api } from '../lib/client';

const KINDS = [['idea', '💡 Idea'], ['bug', '🐞 Algo falla'], ['otro', '💬 Otra cosa']];

export default function SuggestionModal({ onClose }) {
  const router = useRouter();
  const [kind, setKind] = useState('idea');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);
  const campaignId = typeof router.query.campaign === 'string' ? router.query.campaign : null;

  const send = async e => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api('/api/suggestions', { method: 'POST', body: { kind, title, body, page: router.asPath, campaignId } });
      setSent(true);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const seg = on => ({
    flex: '1 1 0', padding: '8px 6px', borderRadius: 9, fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
    border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`, background: on ? 'color-mix(in srgb, var(--accent) 15%, transparent)' : 'transparent', color: 'var(--text-2)',
  });

  return (
    <Modal open onClose={onClose} title={sent ? '' : '💡 Buzón de sugerencias'} width={480}>
      {sent ? (
        <div style={{ textAlign: 'center', padding: '6px 0 4px' }}>
          <div style={{ fontSize: 44 }}>📬</div>
          <h2 style={{ color: 'var(--text-1)', fontSize: 20, margin: '8px 0 6px' }}>¡Recibida, gracias!</h2>
          <p style={{ color: 'var(--text-4)', fontSize: 14, margin: '0 0 18px' }}>Te avisaremos cuando la respondamos o cambie de estado.</p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <Link href="/sugerencias" onClick={onClose}><Button>Ver mis sugerencias</Button></Link>
            <Button variant="primary" onClick={onClose}>Cerrar</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ color: 'var(--text-5)', fontSize: 13, margin: 0, lineHeight: 1.5 }}>Le llega directamente al desarrollador de Arcanum. Cuenta lo que quieras: una idea, algo que no funciona, algo que mejorarías…</p>
          <div style={{ display: 'flex', gap: 6 }}>
            {KINDS.map(([k, l]) => <button key={k} type="button" style={seg(kind === k)} onClick={() => setKind(k)} aria-pressed={kind === k}>{l}</button>)}
          </div>
          <div>
            <Label>Título</Label>
            <Input value={title} onChange={e => setTitle(e.target.value)} maxLength={120} autoFocus
              placeholder={kind === 'bug' ? 'Ej.: El mapa no carga en el móvil' : 'Ej.: Poder tirar dados desde la ficha'} />
          </div>
          <div>
            <Label hint="opcional">Detalles</Label>
            <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={4000} rows={5}
              placeholder={kind === 'bug' ? '¿Qué hacías? ¿Qué esperabas que pasara y qué pasó?' : 'Cuéntalo con calma…'}
              style={{ width: '100%', boxSizing: 'border-box', background: 'var(--bg-input)', border: '1px solid var(--border-input)', borderRadius: 8, padding: '9px 11px', color: 'var(--text-1)', fontSize: 14, fontFamily: 'inherit', resize: 'vertical', outline: 'none' }} />
          </div>
          <div style={{ color: 'var(--text-6)', fontSize: 11.5 }}>Se adjunta en qué pantalla estabas, para encontrarlo antes.</div>
          <ErrorText>{error}</ErrorText>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center' }}>
            <Link href="/sugerencias" onClick={onClose} style={{ color: 'var(--text-5)', fontSize: 13, marginRight: 'auto' }}>Mis sugerencias</Link>
            <Button type="button" onClick={onClose}>Cancelar</Button>
            <Button type="submit" variant="primary" disabled={busy || !title.trim()}>{busy ? 'Enviando…' : '📨 Enviar'}</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
