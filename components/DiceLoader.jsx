// Animación de carga: el emblema de Arcanum (un d20) rodando, con la cara
// cambiando como en una tirada. Ligera: una animación CSS y un número que
// cambia unas pocas veces por segundo. Con «reducir movimiento», solo late.

import { useEffect, useState } from 'react';
import { Emblem } from './brand/Brand';

export default function DiceLoader({ size = 64, label = 'Cargando…', showLabel = true }) {
  const [face, setFace] = useState(20);
  useEffect(() => {
    const t = setInterval(() => setFace(f => {
      let n = f;
      while (n === f) n = 1 + Math.floor(Math.random() * 20);
      return n;
    }), 140);
    return () => clearInterval(t);
  }, []);
  return (
    <div role="status" aria-live="polite" style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: Math.round(size * 0.22) }}>
      <style>{`
        @keyframes arcanum-roll {
          0% { transform: translateY(0) rotate(0deg) scale(1); }
          30% { transform: translateY(-${Math.round(size * 0.28)}px) rotate(160deg) scale(0.92); }
          55% { transform: translateY(0) rotate(300deg) scale(1.04, 0.94); }
          70% { transform: translateY(-${Math.round(size * 0.08)}px) rotate(340deg) scale(1); }
          85%, 100% { transform: translateY(0) rotate(360deg) scale(1); }
        }
        @keyframes arcanum-shadow { 0%, 55%, 85%, 100% { transform: scaleX(1); opacity: 0.45; } 30% { transform: scaleX(0.6); opacity: 0.2; } 70% { transform: scaleX(0.9); opacity: 0.38; } }
        @keyframes arcanum-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } }
        .arcanum-dice { animation: arcanum-roll 1.4s cubic-bezier(.45,.05,.4,1) infinite; transform-origin: 50% 55%; will-change: transform; }
        .arcanum-dice-shadow { animation: arcanum-shadow 1.4s cubic-bezier(.45,.05,.4,1) infinite; }
        @media (prefers-reduced-motion: reduce) { .arcanum-dice, .arcanum-dice-shadow { animation: arcanum-pulse 1.6s ease-in-out infinite; } }
      `}</style>
      <div style={{ position: 'relative', width: size, height: size * 1.18 }}>
        <div className="arcanum-dice" style={{ width: size, height: size }}>
          <Emblem size={size} number={String(face)} />
        </div>
        <div className="arcanum-dice-shadow" style={{ position: 'absolute', left: '18%', right: '18%', bottom: 0, height: Math.max(4, size * 0.08), borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(0,0,0,0.7), transparent)' }} />
      </div>
      {showLabel && <div style={{ color: 'var(--accent-2, #d9b45a)', fontSize: 13.5, letterSpacing: '0.04em' }}>{label}</div>}
      {!showLabel && <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{label}</span>}
    </div>
  );
}
