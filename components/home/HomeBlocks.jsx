// Bloques de la pantalla de inicio (vista). Cada tipo se dibuja con lo que ya
// hay en la campaña (páginas, miembros, mapas) y las opciones del bloque.

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import SessionsBanner from '../sessions/SessionsBanner';
import { IndexCard, PageRow } from './IndexBits';
import { getPageMeta, isMainIndexPage } from '../WikiLayout';
import { Avatar } from '../ui';
import { api } from '../../lib/client';
import { wikiHref } from '../../lib/wiki';
import SmartImg from '../SmartImg';

// El visor de markdown solo se descarga si hay algún bloque de texto.
const WikiContent = dynamic(() => import('../WikiContent'), { ssr: false, loading: () => <div style={{ color: 'var(--text-6)', fontSize: '13px' }}>Cargando…</div> });

export const sectionTitle = {
  color: 'var(--text-5)', fontSize: '11px', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', margin: '0 0 12px',
};
// Recortes (PNG sin fondo): enteros y con un halo suave detrás.
const CUTOUT = { padding: '8%', boxSizing: 'border-box', background: 'radial-gradient(circle at 50% 45%, var(--bg-active, rgba(255,255,255,0.06)), transparent 70%)' };
const card = { background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '12px' };

function Title({ children, count }) {
  if (!children) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
      <h2 style={sectionTitle}>{children}</h2>
      {count !== undefined && <span style={{ color: 'var(--text-6)', fontSize: '11px' }}>({count})</span>}
    </div>
  );
}

const relTime = iso => {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (!Number.isFinite(d)) return '';
  if (d < 60) return 'ahora';
  if (d < 3600) return `hace ${Math.round(d / 60)} min`;
  if (d < 86400) return `hace ${Math.round(d / 3600)} h`;
  if (d < 86400 * 30) return `hace ${Math.round(d / 86400)} d`;
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
};

// ── Portada
function Hero({ block, ctx }) {
  const h = { s: 'clamp(150px, 22vw, 190px)', m: 'clamp(200px, 32vw, 290px)', l: 'clamp(260px, 44vw, 420px)' }[block.height || 'm'];
  const center = block.align !== 'left';
  const title = block.title || ctx.campaign.name;
  return (
    <div style={{
      position: 'relative', minHeight: h, borderRadius: '14px', overflow: 'hidden', display: 'flex',
      alignItems: 'flex-end', justifyContent: center ? 'center' : 'flex-start',
      background: block.imageUrl ? `#0b0a10 center / cover no-repeat url("${block.imageUrl}")` : 'linear-gradient(135deg, var(--accent-dim, #3b2a5a), var(--bg-card))',
      border: '1px solid var(--border-card)',
    }}>
      <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, rgba(0,0,0,${(block.dim ?? 45) / 300}) 0%, rgba(0,0,0,${(block.dim ?? 45) / 100}) 100%)` }} />
      <div style={{ position: 'relative', padding: 'clamp(18px, 4vw, 36px)', textAlign: center ? 'center' : 'left', maxWidth: '820px' }}>
        <h1 style={{
          margin: 0, color: '#fff', fontSize: 'clamp(26px, 5vw, 46px)', lineHeight: 1.1, fontWeight: 700,
          fontFamily: 'var(--font-title, inherit)', letterSpacing: '0.02em', textShadow: '0 2px 18px rgba(0,0,0,0.6)',
        }}>{title}</h1>
        {block.subtitle && (
          <p style={{ margin: '10px 0 0', color: 'rgba(255,255,255,0.86)', fontSize: 'clamp(14px, 2vw, 17px)', lineHeight: 1.55, fontStyle: 'italic', textShadow: '0 1px 10px rgba(0,0,0,0.7)', whiteSpace: 'pre-line' }}>
            {block.subtitle}
          </p>
        )}
      </div>
    </div>
  );
}

function Heading({ block }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', margin: '6px 0 -6px' }}>
      <h2 style={{ margin: 0, color: 'var(--text-1)', fontSize: '19px', fontWeight: 700, letterSpacing: '0.04em', fontFamily: 'var(--font-title, inherit)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{block.title}</h2>
      <span style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg, var(--border-card), transparent)' }} />
    </div>
  );
}

function TextBlock({ block, ctx }) {
  return (
    <div>
      <Title>{block.title}</Title>
      <div className="wiki-content" style={{ ...card, padding: '16px 20px' }}>
        {block.content?.trim()
          ? <WikiContent content={block.content} pages={ctx.pages} campaignId={ctx.campaign.id} role={ctx.me.role} />
          : <div style={{ color: 'var(--text-6)', fontStyle: 'italic', fontSize: '13.5px' }}>{ctx.isDM ? 'Bloque de texto vacío: escríbelo en «Editar inicio».' : ''}</div>}
      </div>
    </div>
  );
}

function Indexes({ block, ctx }) {
  const main = ctx.pages.filter(p => p.is_index && isMainIndexPage(p));
  if (!main.length) return null;
  return (
    <div>
      <h1 style={{ color: 'var(--text-1)', fontSize: '22px', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', fontVariant: 'small-caps', margin: 0 }}>
        {block.title || 'Páginas Índice'}
      </h1>
      <p style={{ color: 'var(--text-6)', fontSize: '13px', margin: '4px 0 16px' }}>{ctx.pages.length} páginas en total · {ctx.campaign.name}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px' }}>
        {main.map(page => <IndexCard key={page.slug} page={page} campaignId={ctx.campaign.id} />)}
      </div>
    </div>
  );
}

function PageCard({ page, campaignId }) {
  const meta = getPageMeta(page);
  return (
    <Link href={wikiHref(campaignId, page.slug)} style={{ textDecoration: 'none' }}>
      <div className="home-card" style={{ ...card, overflow: 'hidden', height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div style={{ aspectRatio: '16 / 10', background: page.image ? 'var(--bg-card)' : 'linear-gradient(135deg, var(--bg-hover), var(--bg-card))', display: 'grid', placeItems: 'center', color: 'var(--text-6)', fontSize: '28px', overflow: 'hidden' }}>
          {page.image
            ? <SmartImg src={page.image} alt="" loading="lazy" cutoutStyle={CUTOUT} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', display: 'block' }} />
            : '📜'}
        </div>
        <div style={{ padding: '10px 12px 12px' }}>
          <div style={{ color: 'var(--text-1)', fontWeight: 600, fontSize: '14px', lineHeight: 1.3 }}>{page.title}</div>
          {meta.subtitle && <div style={{ color: 'var(--text-5)', fontSize: '12px', marginTop: '3px' }}>{meta.subtitle}</div>}
        </div>
      </div>
    </Link>
  );
}

function Featured({ block, ctx }) {
  const bySlug = useMemo(() => new Map(ctx.pages.map(p => [p.slug, p])), [ctx.pages]);
  const list = (block.slugs || []).map(s => bySlug.get(s)).filter(Boolean);
  if (!list.length) return ctx.isDM ? <Empty>Elige las páginas destacadas en «Editar inicio».</Empty> : null;
  return (
    <div>
      <Title>{block.title}</Title>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '12px' }}>
        {list.map(p => <PageCard key={p.slug} page={p} campaignId={ctx.campaign.id} />)}
      </div>
    </div>
  );
}

function Party({ block, ctx }) {
  const people = ctx.members.filter(m => m.role === 'player' || (block.showDM && m.role === 'dm' && m.persona));
  if (!people.length) return null;
  return (
    <div>
      <Title>{block.title}</Title>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '12px' }}>
        {people.map(m => {
          const isDM = m.role === 'dm';
          const name = isDM ? m.persona.name : m.mainCharacter?.name || m.username;
          const img = isDM ? m.persona.imageUrl : m.mainCharacter?.imageUrl || m.avatarUrl;
          return (
            <Link key={m.username} href={`/c/${encodeURIComponent(ctx.campaign.id)}/perfil/${encodeURIComponent(m.username)}`} style={{ textDecoration: 'none' }}>
              <div className="home-card" style={{ ...card, padding: '16px 10px 12px', textAlign: 'center', height: '100%' }}>
                <Avatar name={name} url={img} size={72} ring style={{ margin: '0 auto 10px' }} />
                <div style={{ color: 'var(--text-1)', fontWeight: 600, fontSize: '14px', lineHeight: 1.25, overflowWrap: 'anywhere' }}>{name}</div>
                <div style={{ color: 'var(--text-5)', fontSize: '12px', marginTop: '2px' }}>{isDM ? 'DM' : m.mainCharacter ? m.username : 'sin personaje'}</div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function Recent({ block, ctx }) {
  const list = [...ctx.pages].filter(p => p.updated_at).sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, block.count || 6);
  if (!list.length) return null;
  return (
    <div>
      <Title>{block.title}</Title>
      <div style={{ ...card, overflow: 'hidden' }}>
        {list.map((p, i) => (
          <Link key={p.slug} href={wikiHref(ctx.campaign.id, p.slug)} style={{ textDecoration: 'none' }}>
            <div className="home-row" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', borderTop: i ? '1px solid var(--border-card)' : 'none' }}>
              <span style={{ flex: 1, minWidth: 0, color: 'var(--text-2)', fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</span>
              <span style={{ color: 'var(--text-6)', fontSize: '12px', whiteSpace: 'nowrap' }}>{relTime(p.updated_at)}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function World({ block, ctx }) {
  const [maps, setMaps] = useState(null);
  useEffect(() => {
    let alive = true;
    api(`/api/campaigns/${encodeURIComponent(ctx.campaign.id)}/world`, { redirectOn401: false })
      .then(d => { if (alive) setMaps(d.maps || []); })
      .catch(() => { if (alive) setMaps([]); });
    return () => { alive = false; };
  }, [ctx.campaign.id]);
  if (!maps) return <div style={{ ...card, height: '200px' }} />;
  const map = maps.find(m => m.id === block.mapId) || maps[0];
  if (!map) return ctx.isDM ? <Empty>Aún no hay mapas del mundo.</Empty> : null;
  return (
    <div>
      <Title>{block.title || map.name}</Title>
      <Link href={`/c/${encodeURIComponent(ctx.campaign.id)}/mundo?mapa=${encodeURIComponent(map.id)}`} style={{ textDecoration: 'none' }}>
        <div className="home-card" style={{ ...card, overflow: 'hidden', position: 'relative' }}>
          <div style={{ aspectRatio: '16 / 7', background: map.imageUrl ? `#0b0a10 center / cover no-repeat url("${map.imageUrl}")` : 'var(--bg-hover)' }} />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '28px 16px 12px', background: 'linear-gradient(180deg, transparent, rgba(0,0,0,0.75))', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '10px' }}>
            <span style={{ color: '#fff', fontWeight: 700, fontSize: '16px', textShadow: '0 1px 6px rgba(0,0,0,0.8)' }}>🗺️ {map.name}</span>
            <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: '12.5px', whiteSpace: 'nowrap' }}>{map.party ? '🚩 grupo en el mapa · ' : ''}Abrir →</span>
          </div>
        </div>
      </Link>
    </div>
  );
}

function Quote({ block, ctx }) {
  const quotes = (block.quotes || []).filter(q => q.text);
  // Una al azar cada vez que se entra (cambia también al editar la lista).
  const [seed] = useState(() => Math.random());
  if (!quotes.length) return ctx.isDM ? <Empty>Añade frases a la cita aleatoria en «Editar inicio».</Empty> : null;
  const q = quotes[Math.floor(seed * quotes.length) % quotes.length];
  return (
    <figure style={{ margin: 0, padding: '18px 22px', borderLeft: '3px solid var(--accent)', background: 'linear-gradient(90deg, var(--bg-card), transparent)', borderRadius: '0 12px 12px 0' }}>
      {block.title && <div style={{ ...sectionTitle, marginBottom: '8px' }}>{block.title}</div>}
      <blockquote style={{ margin: 0, color: 'var(--text-1)', fontSize: 'clamp(16px, 2.2vw, 19px)', lineHeight: 1.5, fontStyle: 'italic', fontFamily: 'var(--font-title, Georgia, serif)', whiteSpace: 'pre-line' }}>
        «{q.text}»
      </blockquote>
      {q.by && <figcaption style={{ marginTop: '8px', color: 'var(--text-4)', fontSize: '13px' }}>— {q.by}</figcaption>}
    </figure>
  );
}

function Links({ block }) {
  const items = (block.items || []).filter(i => i.label && i.href);
  if (!items.length) return null;
  const btn = { display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 16px', borderRadius: '10px', textDecoration: 'none', color: 'var(--text-1)', fontSize: '14px', fontWeight: 600, ...card };
  return (
    <div>
      <Title>{block.title}</Title>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
        {items.map((it, i) => (/^https:/i.test(it.href)
          ? <a key={i} className="home-card" href={it.href} target="_blank" rel="noopener noreferrer" style={btn}>{it.emoji && <span>{it.emoji}</span>}{it.label}<span style={{ color: 'var(--text-6)', fontSize: '12px' }}>↗</span></a>
          : <Link key={i} className="home-card" href={it.href} style={btn}>{it.emoji && <span>{it.emoji}</span>}{it.label}</Link>))}
      </div>
    </div>
  );
}

function ImageBlock({ block, ctx }) {
  if (!block.imageUrl) return ctx.isDM ? <Empty>Sube una imagen en «Editar inicio».</Empty> : null;
  const img = <SmartImg src={block.imageUrl} cutoutStyle={{ objectFit: 'contain', background: 'none' }} alt={block.caption || block.title || ''} style={{ display: 'block', width: '100%', maxHeight: '560px', objectFit: 'cover', borderRadius: '12px' }} />;
  const inner = /^https:/i.test(block.href || '') ? <a href={block.href} target="_blank" rel="noopener noreferrer">{img}</a> : block.href ? <Link href={block.href}>{img}</Link> : img;
  return (
    <figure style={{ margin: 0 }}>
      <Title>{block.title}</Title>
      {inner}
      {block.caption && <figcaption style={{ marginTop: '8px', color: 'var(--text-4)', fontSize: '13px', textAlign: 'center', fontStyle: 'italic' }}>{block.caption}</figcaption>}
    </figure>
  );
}

function Countdown({ block, ctx }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t); }, []);
  if (!block.date) return ctx.isDM ? <Empty>Pon la fecha de la cuenta atrás en «Editar inicio».</Empty> : null;
  const target = new Date(block.date.length === 10 ? `${block.date}T00:00` : block.date).getTime();
  const ms = target - now;
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor((ms % 86400000) / 3600000);
  return (
    <div style={{ ...card, padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap' }}>
      <span style={{ fontSize: '30px' }}>⏳</span>
      <div style={{ flex: 1, minWidth: '160px' }}>
        <div style={{ color: 'var(--text-1)', fontWeight: 700, fontSize: '16px' }}>{block.title || 'Cuenta atrás'}</div>
        <div style={{ color: 'var(--text-5)', fontSize: '12.5px', marginTop: '2px' }}>{new Date(target).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
      </div>
      <div style={{ color: 'var(--accent-2)', fontWeight: 800, fontSize: 'clamp(20px, 3vw, 28px)', fontVariantNumeric: 'tabular-nums' }}>
        {ms <= 0 ? (block.done || '¡Ha llegado el día!') : days > 0 ? `${days} ${days === 1 ? 'día' : 'días'}` : `${hours} h`}
      </div>
    </div>
  );
}

function AllPages({ block, ctx }) {
  if (!ctx.pages.length) return null;
  return (
    <div>
      <Title count={ctx.pages.length}>{block.title || 'Todas las páginas'}</Title>
      <div style={{ ...card, borderRadius: '10px', overflow: 'hidden' }}>
        {ctx.pages.map((page, i) => <PageRow key={page.slug} page={page} campaignId={ctx.campaign.id} isLast={i === ctx.pages.length - 1} />)}
      </div>
    </div>
  );
}

function Empty({ children }) {
  return <div style={{ padding: '18px', border: '1px dashed var(--border-card)', borderRadius: '12px', color: 'var(--text-6)', fontSize: '13.5px', textAlign: 'center', fontStyle: 'italic' }}>{children}</div>;
}

const VIEWS = {
  hero: Hero, heading: Heading, text: TextBlock, indexes: Indexes, featured: Featured, party: Party,
  recent: Recent, world: World, quote: Quote, links: Links, image: ImageBlock, countdown: Countdown, allPages: AllPages,
  sessions: ({ ctx }) => <SessionsBanner ctx={ctx} />,
};

export function BlockView({ block, ctx }) {
  const View = VIEWS[block.type];
  return View ? <View block={block} ctx={ctx} /> : null;
}

export const HOME_CSS = `
  .home-card { transition: border-color 0.15s, transform 0.15s, background 0.15s; }
  .home-card:hover { border-color: var(--accent-dim) !important; transform: translateY(-1px); }
  .home-row:hover { background: var(--bg-hover); }
  .home-block:empty { display: none; }
`;
