// El ojito para ver la contraseña que estás escribiendo. Envuelve cualquier
// campo: `render(type)` dibuja el input con type="password" o "text".

import { useState } from 'react';

const Eye = ({ open }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
    {!open && <path d="M4 4l16 16" />}
  </svg>
);

export default function PasswordReveal({ render, color = 'var(--text-4)' }) {
  const [shown, setShown] = useState(false);
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column' }}>
      {render(shown ? 'text' : 'password', { paddingRight: '42px' })}
      <button
        type="button"
        onClick={() => setShown(s => !s)}
        aria-label={shown ? 'Ocultar la contraseña' : 'Ver la contraseña'}
        aria-pressed={shown}
        title={shown ? 'Ocultar la contraseña' : 'Ver la contraseña'}
        style={{
          position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)',
          width: '32px', height: '32px', display: 'grid', placeItems: 'center',
          background: 'none', border: 'none', borderRadius: '6px', cursor: 'pointer', color, opacity: shown ? 1 : 0.75,
        }}
      >
        <Eye open={shown} />
      </button>
    </div>
  );
}
