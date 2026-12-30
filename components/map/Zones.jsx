// Zonas del combate: cómo se dibujan, el panel de una zona y la ventana de
// efectos (los de serie y los propios de la campaña).

import { useState } from 'react';
import { Button, ErrorText, Input, Modal } from '../ui';
import { BUILTIN_EFFECTS, PATTERNS, SHAPES } from '../../lib/zones';

export const DEFAULT_EFFECT = BUILTIN_EFFECTS.find(e => e.id === 'zona');
export const effectById = (effects, id) => effects.find(e => e.id === id) || DEFAULT_EFFECT;
const pid = id => `zfx-${String(id).replace(/[^\w-]/g, '')}`;

// Dibujo del relleno de cada efecto, en casillas (se repite por el mapa).
function PatternShapes({ pattern, color, s }) {
  const light = 'rgba(255,255,255,0.55)';
  const dark = 'rgba(0,0,0,0.35)';
  switch (pattern) {
    case 'flames':
      return (<>
        <path d={`M${s * 0.15} ${s} C ${s * 0.05} ${s * 0.6}, ${s * 0.35} ${s * 0.55}, ${s * 0.25} ${s * 0.2} C ${s * 0.5} ${s * 0.5}, ${s * 0.45} ${s * 0.75}, ${s * 0.4} ${s}`} fill="rgba(253,224,71,0.55)" />
        <path d={`M${s * 0.6} ${s} C ${s * 0.5} ${s * 0.7}, ${s * 0.8} ${s * 0.6}, ${s * 0.72} ${s * 0.35} C ${s * 0.95} ${s * 0.6}, ${s * 0.9} ${s * 0.8}, ${s * 0.85} ${s}`} fill="rgba(254,240,138,0.45)" />
      </>);
    case 'smoke':
      return (<>
        <circle cx={s * 0.3} cy={s * 0.35} r={s * 0.32} fill={light} opacity="0.35" />
        <circle cx={s * 0.75} cy={s * 0.7} r={s * 0.28} fill={light} opacity="0.28" />
        <circle cx={s * 0.85} cy={s * 0.15} r={s * 0.18} fill={dark} opacity="0.3" />
      </>);
    case 'frost':
      return [0, 60, 120].map(a => (
        <line key={a} x1={s * 0.5 - Math.cos(a * Math.PI / 180) * s * 0.3} y1={s * 0.5 - Math.sin(a * Math.PI / 180) * s * 0.3}
          x2={s * 0.5 + Math.cos(a * Math.PI / 180) * s * 0.3} y2={s * 0.5 + Math.sin(a * Math.PI / 180) * s * 0.3} stroke="rgba(255,255,255,0.75)" strokeWidth={s * 0.04} strokeLinecap="round" />
      ));
    case 'bubbles':
      return (<>
        <circle cx={s * 0.3} cy={s * 0.3} r={s * 0.14} fill="none" stroke={light} strokeWidth={s * 0.035} />
        <circle cx={s * 0.72} cy={s * 0.62} r={s * 0.2} fill="none" stroke={light} strokeWidth={s * 0.035} />
        <circle cx={s * 0.25} cy={s * 0.8} r={s * 0.07} fill={light} />
      </>);
    case 'sparkle':
      return [[0.28, 0.3, 0.12], [0.72, 0.7, 0.09], [0.78, 0.22, 0.05]].map(([x, y, r], i) => (
        <path key={i} d={`M${s * x} ${s * (y - r)} L${s * (x + r * 0.25)} ${s * (y - r * 0.25)} L${s * (x + r)} ${s * y} L${s * (x + r * 0.25)} ${s * (y + r * 0.25)} L${s * x} ${s * (y + r)} L${s * (x - r * 0.25)} ${s * (y + r * 0.25)} L${s * (x - r)} ${s * y} L${s * (x - r * 0.25)} ${s * (y - r * 0.25)} Z`} fill="rgba(255,255,255,0.8)" />
      ));
    case 'waves':
      return [0.3, 0.75].map(y => (
        <path key={y} d={`M0 ${s * y} Q ${s * 0.25} ${s * (y - 0.12)}, ${s * 0.5} ${s * y} T ${s} ${s * y}`} fill="none" stroke={light} strokeWidth={s * 0.04} />
      ));
    case 'bolts':
      return <path d={`M${s * 0.55} 0 L${s * 0.3} ${s * 0.5} L${s * 0.52} ${s * 0.5} L${s * 0.35} ${s}`} fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth={s * 0.05} strokeLinejoin="round" />;
    case 'hatch':
      return <path d={`M0 ${s} L${s} 0 M${-s * 0.5} ${s * 0.5} L${s * 0.5} ${-s * 0.5} M${s * 0.5} ${s * 1.5} L${s * 1.5} ${s * 0.5}`} stroke={dark} strokeWidth={s * 0.08} />;
    case 'runes':
      return (<>
        <circle cx={s * 0.5} cy={s * 0.5} r={s * 0.26} fill="none" stroke={light} strokeWidth={s * 0.03} />
        <path d={`M${s * 0.5} ${s * 0.28} L${s * 0.5} ${s * 0.72} M${s * 0.5} ${s * 0.4} L${s * 0.64} ${s * 0.32} M${s * 0.5} ${s * 0.55} L${s * 0.36} ${s * 0.47}`} stroke={light} strokeWidth={s * 0.035} strokeLinecap="round" />
      </>);
    default:
      return null;
  }
}

function ZoneDefs({ effects, cell }) {
  const s = Math.max(16, cell);
  return (
    <defs>
      {effects.filter(e => e.pattern && e.pattern !== 'solid').map(e => (
        <pattern key={e.id} id={pid(e.id)} patternUnits="userSpaceOnUse" width={s} height={s}>
          <PatternShapes pattern={e.pattern} color={e.color} s={s} />
        </pattern>
      ))}
    </defs>
  );
}

const pathOf = pts => (pts.length ? `M${pts.map(p => `${p.x},${p.y}`).join('L')}Z` : '');

// Las zonas sobre el mapa. `polyFor` da el polígono ya recortado (servidor),
// movido si va pegada a una ficha que se está arrastrando.
export function ZoneLayer({ zones, effects, cell, inv, selectedId, interactive, canEdit, polyFor, draft, labelFor }) {
  return (
    <svg style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1, overflow: 'visible', zIndex: 5, pointerEvents: 'none' }}>
      <ZoneDefs effects={effects} cell={cell} />
      {zones.map(z => {
        const e = effectById(effects, z.effect);
        const pts = polyFor(z);
        if (pts.length < 3) return null;
        const d = pathOf(pts);
        const sel = selectedId === z.id;
        const lp = labelFor(z, pts);
        return (
          <g key={z.id} data-zone={z.id} style={{ pointerEvents: interactive ? 'auto' : 'none', cursor: interactive ? (canEdit(z) && !z.attach ? 'move' : 'pointer') : 'default' }}>
            <path d={d} fill={e.color} fillOpacity={e.opacity} />
            {e.pattern !== 'solid' && <path d={d} fill={`url(#${pid(e.id)})`} opacity={Math.min(1, e.opacity + 0.35)} />}
            <path d={d} fill="none" stroke={sel ? '#fff' : e.color} strokeOpacity={sel ? 1 : 0.9} strokeWidth={(sel ? 3 : 2) * inv}
              strokeDasharray={z.hidden ? `${8 * inv} ${5 * inv}` : sel ? `${10 * inv} ${4 * inv}` : undefined} />
            <g transform={`translate(${lp.x} ${lp.y}) scale(${inv})`} style={{ pointerEvents: 'none' }}>
              <text textAnchor="middle" dominantBaseline="middle" fontSize="13" fontWeight="700" fill="#fff" stroke="rgba(0,0,0,0.75)" strokeWidth="3" paintOrder="stroke"
                fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif">
                {`${e.emoji ? `${e.emoji} ` : ''}${z.name || e.name}${z.rounds ? ` · ${z.rounds}r` : ''}${z.hidden ? ' 🙈' : ''}`}
              </text>
            </g>
          </g>
        );
      })}
      {draft && draft.pts.length >= 3 && (() => {
        const e = effectById(effects, draft.effect);
        const d = pathOf(draft.pts);
        return (
          <g style={{ pointerEvents: 'none' }}>
            <path d={d} fill={e.color} fillOpacity={e.opacity * 0.8} />
            <path d={d} fill="none" stroke="#fff" strokeWidth={2 * inv} strokeDasharray={`${8 * inv} ${5 * inv}`} />
            <g transform={`translate(${draft.label.x} ${draft.label.y}) scale(${inv})`}>
              <text textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff" stroke="rgba(0,0,0,0.8)" strokeWidth="3" paintOrder="stroke" fontFamily="-apple-system, sans-serif">{draft.text}</text>
            </g>
          </g>
        );
      })()}
    </svg>
  );
}

const panel = {
  pointerEvents: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px 12px', borderRadius: '14px',
  background: 'rgba(12,10,20,0.94)', backdropFilter: 'blur(8px)', maxWidth: '100%', width: 590, color: '#e5e7eb', fontSize: 13,
};
const mini = on => ({
  padding: '3px 9px', borderRadius: '8px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
  border: `1px solid ${on ? 'var(--accent, #e8b04a)' : 'rgba(255,255,255,0.18)'}`, background: on ? 'rgba(232,176,74,0.18)' : 'transparent', color: on ? '#fff' : '#cbd5e1',
});
const row = { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' };

// Panel de la zona elegida.
export function ZonePanel({ zone, effects, tokens, editable, isDM, me, unit, onChange, onDelete, onClose }) {
  const e = effectById(effects, zone.effect);
  const usable = effects.filter(x => x.status === 'approved');
  const attachable = tokens.filter(t => isDM || t.owner === me);
  const sizeLabel = zone.shape === 'circle' ? 'Radio' : zone.shape === 'square' ? 'Lado' : 'Largo';
  return (
    <div style={{ ...panel, border: `1px solid ${e.color}` }}>
      <div style={row}>
        <span style={{ fontSize: 16 }}>{e.emoji || '⭕'}</span>
        {editable
          ? <input value={zone.name} maxLength={60} onChange={ev => onChange({ name: ev.target.value }, true)} onBlur={ev => onChange({ name: ev.target.value })} aria-label="Nombre de la zona"
              style={{ flex: '1 1 160px', minWidth: 0, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 8, color: '#fff', padding: '4px 8px', fontWeight: 700 }} />
          : <strong style={{ flex: 1, color: '#fff' }}>{zone.name || e.name}</strong>}
        <span style={{ color: '#9ca3af', fontSize: 12 }}>de {zone.owner}</span>
        <button type="button" onClick={onClose} aria-label="Cerrar" style={{ background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer', fontSize: 14 }}>✕</button>
      </div>
      {editable && (
        <>
          <div style={row}>
            <select value={zone.effect} onChange={ev => onChange({ effect: ev.target.value })} aria-label="Efecto"
              style={{ background: '#1a1625', color: '#fff', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 8, padding: '4px 6px' }}>
              {usable.map(x => <option key={x.id} value={x.id}>{x.emoji} {x.name}{x.opaque ? ' · tapa la vista' : ''}{x.light ? ' · ilumina' : ''}</option>)}
            </select>
            {Object.entries(SHAPES).map(([k, l]) => <button key={k} type="button" style={mini(zone.shape === k)} onClick={() => onChange({ shape: k })}>{l}</button>)}
          </div>
          <div style={row}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 200px' }}>
              {sizeLabel}: <strong style={{ color: '#fff', minWidth: 46 }}>{zone.size}{unit ? ` (${Math.round(zone.size * unit.size * 10) / 10} ${unit.label})` : ''}</strong>
              <input type="range" min={0.5} max={30} step={0.5} value={zone.size} onChange={ev => onChange({ size: Number(ev.target.value) }, true)} onPointerUp={ev => onChange({ size: Number(ev.target.value) })} onKeyUp={ev => onChange({ size: Number(ev.target.value) })} style={{ flex: 1 }} aria-label={sizeLabel} />
            </label>
            {zone.shape === 'cone' && [30, 60, 90, 120].map(a => <button key={a} type="button" style={mini(zone.angle === a)} onClick={() => onChange({ angle: a })}>{a}°</button>)}
            {zone.shape === 'line' && [0.5, 1, 2, 3].map(w => <button key={w} type="button" style={mini(zone.width === w)} onClick={() => onChange({ width: w })}>{w === 0.5 ? '½' : w} ancho</button>)}
          </div>
          {zone.shape !== 'circle' && (
            <label style={{ ...row }}>
              Dirección
              <input type="range" min={0} max={359} step={5} value={((zone.dir % 360) + 360) % 360} onChange={ev => onChange({ dir: Number(ev.target.value) }, true)} onPointerUp={ev => onChange({ dir: Number(ev.target.value) })} onKeyUp={ev => onChange({ dir: Number(ev.target.value) })} style={{ flex: 1 }} aria-label="Dirección" />
            </label>
          )}
          <div style={row}>
            <span>Dura:</span>
            {[null, 1, 2, 3, 5, 10].map(r => <button key={String(r)} type="button" style={mini(zone.rounds === r)} onClick={() => onChange({ rounds: r })}>{r === null ? '∞' : `${r} ${r === 1 ? 'ronda' : 'rondas'}`}</button>)}
          </div>
          <div style={row}>
            <span>Pegada a:</span>
            <select value={zone.attach || ''} onChange={ev => onChange({ attach: ev.target.value || null })} aria-label="Pegada a una ficha"
              style={{ background: '#1a1625', color: '#fff', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 8, padding: '4px 6px', maxWidth: 220 }}>
              <option value="">Nada (fija en el mapa)</option>
              {attachable.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            {isDM && (
              <>
                <button type="button" style={mini(zone.clip)} onClick={() => onChange({ clip: !zone.clip })} title="Las paredes y puertas cerradas cortan la zona">🧱 Paredes la cortan</button>
                <button type="button" style={mini(zone.hidden)} onClick={() => onChange({ hidden: !zone.hidden })} title="Solo la ves tú">{zone.hidden ? '🙈 Oculta' : '👁️ Visible'}</button>
              </>
            )}
            <span style={{ flex: 1 }} />
            <button type="button" style={{ ...mini(false), color: '#fca5a5' }} onClick={onDelete}>Quitar</button>
          </div>
        </>
      )}
      {!editable && (
        <div style={{ color: '#9ca3af', fontSize: 12.5 }}>
          {e.name}{zone.rounds ? ` · quedan ${zone.rounds} ${zone.rounds === 1 ? 'ronda' : 'rondas'}` : ''}{e.opaque ? ' · no deja ver a través' : ''}{e.light ? ' · ilumina' : ''}
        </div>
      )}
    </div>
  );
}

// ── Efectos: lista, crear y (DM) aceptar
const emptyEffect = { name: '', emoji: '✨', color: '#a855f7', pattern: 'sparkle', opacity: 0.4, opaque: false, light: false };

function Swatch({ e, size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" style={{ flexShrink: 0, borderRadius: 6, border: `1px solid ${e.color}` }} aria-hidden="true">
      <defs><pattern id={`sw-${pid(e.id || 'new')}`} patternUnits="userSpaceOnUse" width="28" height="28"><PatternShapes pattern={e.pattern} color={e.color} s={28} /></pattern></defs>
      <rect width="28" height="28" fill={e.color} fillOpacity={e.opacity} />
      {e.pattern !== 'solid' && <rect width="28" height="28" fill={`url(#sw-${pid(e.id || 'new')})`} opacity={Math.min(1, e.opacity + 0.35)} />}
    </svg>
  );
}

function EffectForm({ initial, isDM, onSave, onCancel }) {
  const [e, setE] = useState({ ...emptyEffect, ...initial });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = p => setE(x => ({ ...x, ...p }));
  const save = async () => {
    setBusy(true); setError(null);
    try { await onSave(e); } catch (err) { setError(err.message); setBusy(false); }
  };
  const lab = { display: 'block', color: 'var(--text-5)', fontSize: 12, fontWeight: 600, marginBottom: 4 };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <label style={{ flex: '0 0 64px' }}><span style={lab}>Emoji</span><Input value={e.emoji} maxLength={8} onChange={ev => set({ emoji: ev.target.value })} style={{ textAlign: 'center' }} /></label>
        <label style={{ flex: '1 1 200px' }}><span style={lab}>Nombre</span><Input value={e.name} maxLength={40} placeholder="Muro de espinas" onChange={ev => set({ name: ev.target.value })} autoFocus /></label>
        <label style={{ flex: '0 0 70px' }}><span style={lab}>Color</span><input type="color" value={e.color} onChange={ev => set({ color: ev.target.value })} style={{ width: '100%', height: 38, border: '1px solid var(--border)', borderRadius: 8, background: 'transparent', cursor: 'pointer' }} /></label>
        <Swatch e={e} size={38} />
      </div>
      <div>
        <span style={lab}>Dibujo</span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {Object.entries(PATTERNS).map(([k, l]) => (
            <button key={k} type="button" onClick={() => set({ pattern: k })} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', borderRadius: 8, cursor: 'pointer', fontSize: 12.5, border: `1px solid ${e.pattern === k ? 'var(--accent)' : 'var(--border)'}`, background: e.pattern === k ? 'color-mix(in srgb, var(--accent) 15%, transparent)' : 'transparent', color: 'var(--text-2)' }}>
              <Swatch e={{ ...e, id: `p-${k}`, pattern: k }} size={20} />{l}
            </button>
          ))}
        </div>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-3)', fontSize: 13 }}>
        Intensidad <input type="range" min={0.1} max={0.9} step={0.05} value={e.opacity} onChange={ev => set({ opacity: Number(ev.target.value) })} style={{ flex: 1 }} />
      </label>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', color: 'var(--text-3)', fontSize: 13 }}>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={e.opaque} onChange={ev => set({ opaque: ev.target.checked, light: ev.target.checked ? false : e.light })} /> 💨 Tapa la visión (humo, oscuridad)</label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={e.light} onChange={ev => set({ light: ev.target.checked, opaque: ev.target.checked ? false : e.opaque })} /> 💡 Ilumina</label>
      </div>
      {!isDM && <div style={{ color: '#fcd34d', fontSize: 12.5 }}>El DM tiene que aceptarlo antes de que puedas usarlo.</div>}
      <ErrorText>{error}</ErrorText>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <Button onClick={onCancel} disabled={busy}>Cancelar</Button>
        <Button variant="primary" onClick={save} disabled={busy || !e.name.trim()}>{busy ? 'Guardando…' : isDM ? 'Guardar' : 'Proponer al DM'}</Button>
      </div>
    </div>
  );
}

export function EffectsModal({ effects, isDM, me, api, onClose }) {
  const [form, setForm] = useState(null); // null | {} (nuevo) | efecto
  const [error, setError] = useState(null);
  const custom = effects.filter(e => !e.builtin);
  const pending = custom.filter(e => e.status === 'pending');
  const approved = custom.filter(e => e.status === 'approved');
  const act = async fn => { setError(null); try { await fn(); } catch (err) { setError(err.message); } };
  const Item = ({ e }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderTop: '1px solid var(--border-card)' }}>
      <Swatch e={e} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: 'var(--text-1)', fontWeight: 600, fontSize: 13.5 }}>{e.emoji} {e.name}</div>
        <div style={{ color: 'var(--text-6)', fontSize: 11.5 }}>
          {[PATTERNS[e.pattern], e.opaque && 'tapa la visión', e.light && 'ilumina', !e.builtin && `de ${e.owner}`, e.status === 'pending' && 'pendiente'].filter(Boolean).join(' · ')}
        </div>
      </div>
      {!e.builtin && isDM && e.status === 'pending' && <Button size="sm" variant="primary" onClick={() => act(() => api('PATCH', { id: e.id, status: 'approved' }))}>✓ Aceptar</Button>}
      {!e.builtin && (isDM || (e.owner === me && e.status === 'pending')) && <Button size="sm" onClick={() => setForm(e)}>Editar</Button>}
      {!e.builtin && (isDM || e.owner === me) && (
        <Button size="sm" variant="danger" onClick={() => { if (confirm(isDM && e.status === 'pending' && e.owner !== me ? `¿Rechazar «${e.name}»?` : `¿Borrar «${e.name}»?`)) act(() => api('DELETE', { id: e.id })); }}>
          {isDM && e.status === 'pending' && e.owner !== me ? 'Rechazar' : 'Borrar'}
        </Button>
      )}
    </div>
  );
  return (
    <Modal open onClose={onClose} title={form ? (form.id ? `Editar «${form.name}»` : 'Nuevo efecto') : '✨ Efectos de las zonas'} width={600}>
      {form ? (
        <EffectForm initial={form} isDM={isDM} onCancel={() => setForm(null)}
          onSave={async e => { await (form.id ? api('PATCH', { ...e, id: form.id }) : api('POST', { effect: e })); setForm(null); }} />
      ) : (
        <>
          <p style={{ color: 'var(--text-4)', fontSize: 13, margin: '0 0 10px', lineHeight: 1.5 }}>
            El efecto es el aspecto de la zona. {isDM ? 'Los que propongan los jugadores aparecen aquí para que los aceptes.' : 'Puedes proponer el tuyo para tus hechizos; el DM tiene que aceptarlo.'}
          </p>
          <Button variant="primary" onClick={() => setForm({})}>＋ {isDM ? 'Nuevo efecto' : 'Proponer un efecto'}</Button>
          <ErrorText>{error}</ErrorText>
          {pending.length > 0 && <h3 style={{ color: '#fcd34d', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '16px 0 4px' }}>Pendientes de aceptar</h3>}
          {pending.map(e => <Item key={e.id} e={e} />)}
          {approved.length > 0 && <h3 style={{ color: 'var(--text-5)', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '16px 0 4px' }}>De la campaña</h3>}
          {approved.map(e => <Item key={e.id} e={e} />)}
          <h3 style={{ color: 'var(--text-5)', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '16px 0 4px' }}>De serie</h3>
          {effects.filter(e => e.builtin).map(e => <Item key={e.id} e={e} />)}
        </>
      )}
    </Modal>
  );
}
