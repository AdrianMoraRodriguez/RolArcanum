// En el combate, con un compañero elegido: su vida (dueño y DM) y sus estados.

import { useState } from 'react';
import { CONDITIONS } from '../combat/Enemies';

const pill = { padding: '3px 9px', borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', border: '1px solid rgba(255,255,255,0.18)', background: 'transparent', color: '#e5e7eb' };

export default function CompanionControls({ token, canEdit, onPatch, onSize }) {
  const hp = token.companion?.hp;
  const conditions = token.companion?.conditions || [];
  const [amount, setAmount] = useState('');
  const [cond, setCond] = useState('');
  const n = Math.max(0, Math.round(Number(amount) || 0));
  const setHp = current => onPatch({ hp: { current: Math.max(-999, Math.min(hp.max || 9999, current)), max: hp.max } });
  const addCond = () => {
    const v = cond.trim();
    setCond('');
    if (v && !conditions.includes(v)) onPatch({ conditions: [...conditions, v] });
  };
  return (
    <>
      {hp && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }} aria-label={`${hp.label} del compañero`}>
          <span style={{ color: '#fca5a5', fontSize: 12.5, fontWeight: 700 }}>❤️ {hp.current}/{hp.max}</span>
          {canEdit && (
            <>
              <input type="number" inputMode="numeric" min="0" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" aria-label="Cantidad"
                style={{ width: 52, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 8, color: '#fff', padding: '3px 6px', fontSize: 12.5 }} />
              <button type="button" style={{ ...pill, color: '#fca5a5' }} disabled={!n} onClick={() => { setHp(hp.current - n); setAmount(''); }}>− Daño</button>
              <button type="button" style={{ ...pill, color: '#86efac' }} disabled={!n} onClick={() => { setHp(hp.current + n); setAmount(''); }}>+ Curar</button>
            </>
          )}
        </span>
      )}
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
        {conditions.map(c => (
          <span key={c} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '1px 8px', borderRadius: 99, fontSize: 11.5, fontWeight: 600, background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', color: '#fca5a5' }}>
            {c}{canEdit && <button type="button" aria-label={`Quitar ${c}`} onClick={() => onPatch({ conditions: conditions.filter(x => x !== c) })} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0, fontSize: 11 }}>✕</button>}
          </span>
        ))}
        {canEdit && (
          <input list="arcanum-conditions" value={cond} onChange={e => setCond(e.target.value)} placeholder="＋ estado" aria-label="Añadir estado al compañero"
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCond(); } }} onBlur={addCond}
            style={{ width: 96, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 99, color: '#fff', padding: '2px 9px', fontSize: 12 }} />
        )}
      </span>
      {onSize && (
        <span style={{ display: 'inline-flex', gap: 4 }}>
          {[0.5, 1, 2, 3].map(s => (
            <button key={s} type="button" onClick={() => onSize(s)} style={{ ...pill, borderColor: token.size === s ? 'var(--accent, #e8b04a)' : 'rgba(255,255,255,0.18)' }}>{s === 0.5 ? '½' : `${s}×`}</button>
          ))}
        </span>
      )}
    </>
  );
}
export { CONDITIONS };
