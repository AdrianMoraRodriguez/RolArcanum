// «Qué hay de nuevo»: al entrar tras una actualización (una versión nueva en
// lib/changelog.js) sale una vez por usuario. También da al menú de usuario
// lo que necesita (si es el desarrollador y cuántas sugerencias nuevas hay).

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, Modal } from './ui';
import { api } from '../lib/client';
import { CURRENT, unseenReleases } from '../lib/changelog';

let shared = null;          // una consulta por carga de la página
const listeners = new Set();
function load(force = false) {
  if (!shared || force) {
    shared = api('/api/me/updates', { redirectOn401: false }).catch(() => null);
    shared.then(d => listeners.forEach(fn => fn(d)));
  }
  return shared;
}

export function useUpdates() {
  const [data, setData] = useState(null);
  useEffect(() => {
    listeners.add(setData);
    load().then(setData);
    return () => listeners.delete(setData);
  }, []);
  return data;
}
export const refreshUpdates = () => load(true);

export function ReleaseList({ releases, isDM }) {
  return releases.map(r => (
    <section key={r.version} style={{ marginBottom: 18 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <span style={{ color: 'var(--accent-2)', fontWeight: 800, fontSize: 13, letterSpacing: '0.04em' }}>v{r.version}</span>
        <strong style={{ color: 'var(--text-1)', fontSize: 16, fontFamily: 'var(--font-display, inherit)' }}>{r.name}</strong>
        <span style={{ color: 'var(--text-6)', fontSize: 12 }}>{new Date(`${r.date}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
      </div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {r.items.map(([emoji, text]) => (
          <li key={text} style={{ display: 'flex', gap: 10, color: 'var(--text-2)', fontSize: 14, lineHeight: 1.45 }}>
            <span style={{ width: 22, flexShrink: 0, textAlign: 'center' }}>{emoji}</span><span>{text}</span>
          </li>
        ))}
      </ul>
      {isDM && r.dm?.length > 0 && (
        <>
          <div style={{ color: 'var(--text-5)', fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '12px 0 6px' }}>Para el DM</div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {r.dm.map(([emoji, text]) => (
              <li key={text} style={{ display: 'flex', gap: 10, color: 'var(--text-2)', fontSize: 14, lineHeight: 1.45 }}>
                <span style={{ width: 22, flexShrink: 0, textAlign: 'center' }}>{emoji}</span><span>{text}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  ));
}

export default function WhatsNew() {
  const data = useUpdates();
  const [open, setOpen] = useState(false);
  const [releases, setReleases] = useState([]);

  useEffect(() => {
    if (!data || data.seen === CURRENT.version) return;
    const list = unseenReleases(data.seen);
    if (!list.length) return;
    // Quien se registró después de esta versión no la ve como novedad.
    const joined = new Date(data.createdAt).getTime();
    const released = new Date(`${CURRENT.date}T23:59:59`).getTime();
    if (!data.seen && joined > released) { api('/api/me/updates', { method: 'POST', body: { version: CURRENT.version } }).catch(() => {}); return; }
    setReleases(list);
    setOpen(true);
  }, [data]);

  const close = () => {
    setOpen(false);
    api('/api/me/updates', { method: 'POST', body: { version: CURRENT.version } }).then(() => refreshUpdates()).catch(() => {});
  };

  if (!open) return null;
  return (
    <Modal open onClose={close} title="" width={520}>
      <div style={{ textAlign: 'center', margin: '-6px 0 18px' }}>
        <div style={{ fontSize: 42, lineHeight: 1 }}>🎉</div>
        <div style={{ color: 'var(--text-5)', fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', marginTop: 10 }}>Arcanum se ha actualizado</div>
        <h2 style={{ color: 'var(--text-1)', fontSize: 24, margin: '4px 0 0', fontFamily: 'var(--font-display, inherit)' }}>{CURRENT.name}</h2>
        <div style={{ color: 'var(--accent-2)', fontWeight: 700, fontSize: 13, marginTop: 2 }}>Versión {CURRENT.version}</div>
      </div>
      <div style={{ maxHeight: '52vh', overflowY: 'auto', paddingRight: 4 }}>
        <ReleaseList releases={releases} isDM={data?.isDM} />
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
        <Link href="/novedades" onClick={close} style={{ color: 'var(--text-4)', fontSize: 13 }}>Todas las novedades</Link>
        <Button variant="primary" onClick={close}>¡A jugar!</Button>
      </div>
    </Modal>
  );
}
