// Carga esqueleto: la forma de la página mientras llegan los datos, con un
// brillo que la recorre. Así la pantalla no se queda en negro y el contenido
// aparece en su sitio.

import DiceLoader from './DiceLoader';

const SHIMMER = `
  @keyframes arcanum-shimmer { 0% { background-position: -400px 0; } 100% { background-position: 400px 0; } }
  .arcanum-bone {
    background: linear-gradient(90deg, var(--bg-hover, rgba(255,255,255,0.05)) 0px, rgba(255,255,255,0.09) 120px, var(--bg-hover, rgba(255,255,255,0.05)) 240px);
    background-size: 800px 100%;
    animation: arcanum-shimmer 1.4s linear infinite;
  }
  @media (prefers-reduced-motion: reduce) { .arcanum-bone { animation: none; } }
`;

export function Bone({ w = '100%', h = 14, r = 8, style }) {
  return <div className="arcanum-bone" aria-hidden="true" style={{ width: w, height: h, borderRadius: r, flexShrink: 0, ...style }} />;
}

export function SkeletonStyles() {
  return <style>{SHIMMER}</style>;
}

const card = { background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: 14, padding: 14 };

// kind: 'cards' (rejilla de tarjetas), 'list' (filas), 'sheet' (ficha), 'text' (página),
// 'map' (mapa a pantalla completa).
export function PageSkeleton({ kind = 'cards', title = true, label = 'Cargando…' }) {
  return (
    <div style={{ padding: '28px clamp(14px, 3vw, 32px) 40px', maxWidth: 1200 }} aria-busy="true">
      <SkeletonStyles />
      {title && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 22 }}>
          <DiceLoader size={34} label={label} showLabel={false} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Bone w="min(320px, 60%)" h={24} />
            <Bone w="min(480px, 80%)" h={12} />
          </div>
        </div>
      )}
      {kind === 'cards' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} style={{ ...card, padding: 0, overflow: 'hidden' }}>
              <Bone h={120} r={0} />
              <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}><Bone w="70%" h={16} /><Bone w="45%" h={11} /></div>
            </div>
          ))}
        </div>
      )}
      {kind === 'list' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} style={{ ...card, display: 'flex', gap: 12, alignItems: 'center' }}>
              <Bone w={44} h={44} r={10} />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}><Bone w={`${50 + ((i * 17) % 35)}%`} h={15} /><Bone w="35%" h={11} /></div>
            </div>
          ))}
        </div>
      )}
      {kind === 'sheet' && (
        <>
          <div style={{ display: 'flex', gap: 20, alignItems: 'center', marginBottom: 22 }}>
            <Bone w={110} h={110} r={16} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}><Bone w="40%" h={30} /><Bone w="25%" h={12} /></div>
          </div>
          {[0, 1].map(s => (
            <div key={s} style={{ ...card, marginBottom: 16 }}>
              <Bone w={160} h={18} style={{ marginBottom: 14 }} />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
                {Array.from({ length: 6 }, (_, i) => <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><Bone w="50%" h={10} /><Bone h={36} /></div>)}
              </div>
            </div>
          ))}
        </>
      )}
      {kind === 'text' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 820 }}>
          {[96, 88, 92, 70, 0, 94, 85, 60].map((w, i) => (w ? <Bone key={i} w={`${w}%`} h={13} /> : <div key={i} style={{ height: 10 }} />))}
        </div>
      )}
      {kind === 'map' && (
        <div style={{ ...card, height: 'min(70vh, 640px)', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden' }}>
          <Bone w="100%" h="100%" r={10} style={{ position: 'absolute', inset: 0 }} />
          <div style={{ position: 'relative' }}><DiceLoader size={56} label={label} /></div>
        </div>
      )}
    </div>
  );
}

// Toda la ventana de una campaña (barra lateral, cabecera y contenido) mientras
// se carga la primera vez.
export function AppSkeleton() {
  return (
    <div style={{ display: 'flex', minHeight: '100vh' }} aria-busy="true">
      <SkeletonStyles />
      <aside className="wl-hide-mobile" style={{ width: 230, flexShrink: 0, borderRight: '1px solid var(--border-card)', padding: '16px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14 }}><Bone w={34} h={34} r={9} /><Bone w="60%" h={14} /></div>
        {[0, 1, 2].map(g => (
          <div key={g} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 12 }}>
            <Bone w="35%" h={9} />
            {Array.from({ length: g === 1 ? 6 : 3 }, (_, i) => <Bone key={i} w={`${55 + ((i * 13 + g * 7) % 30)}%`} h={13} />)}
          </div>
        ))}
      </aside>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ height: 53, borderBottom: '1px solid var(--border-card)', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px' }}>
          <Bone w={33} h={33} r={8} /><Bone w="min(260px, 40%)" h={33} r={8} /><div style={{ flex: 1 }} /><Bone w={33} h={33} r={99} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '12vh 20px' }}>
          <DiceLoader size={72} />
        </div>
      </div>
    </div>
  );
}
