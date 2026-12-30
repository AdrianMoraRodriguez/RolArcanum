// Envoltorio de todas las páginas de una campaña (/c/[campaign]/…):
// carga la campaña, comprueba el acceso, pinta el layout y añade los botones
// flotantes de notas y mensajes.

import { AppSkeleton } from './Skeleton';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { createContext, useContext, useEffect, useState } from 'react';
import WikiLayout from './WikiLayout';
import NotesButton from './NotesButton';
import dynamic from 'next/dynamic';
import MessageButton from './MessageButton';
import ShowCenter from './ShowCenter';
import CombatToast from './CombatToast';
import ViewAsBar from './ViewAsBar';
import { Loading, Screen } from './ui';
import { useCampaign } from '../hooks/useCampaign';
import { api } from '../lib/client';

// El panel de notas (con su visor de markdown) solo se descarga al abrirlo.
const NotesPanel = dynamic(() => import('./NotesPanel'), { ssr: false });
// Igual los mensajes: se descargan la primera vez que se abren.
const Messenger = dynamic(() => import('./Messenger'), { ssr: false });

const CampaignContext = createContext(null);
const UNREAD = new Map(); // campaña → { n, at }

export function useCampaignContext() {
  return useContext(CampaignContext);
}

function FloatingTools({ ctx }) {
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesLoaded, setNotesLoaded] = useState(false);
  const [messagesLoaded, setMessagesLoaded] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  if (messagesOpen && !messagesLoaded) setMessagesLoaded(true);
  const [unread, setUnread] = useState(0);
  const [initialConversation, setInitialConversation] = useState(null);
  const campaignId = ctx.campaign.id;
  const router = useRouter();

  // ?mensajes=<id> (desde un aviso) abre esa conversación.
  useEffect(() => {
    const id = router.query.mensajes;
    if (typeof id !== 'string' || !id) return;
    setInitialConversation(id);
    setMessagesOpen(true);
    const { mensajes, ...rest } = router.query;
    router.replace({ pathname: router.pathname, query: rest }, undefined, { shallow: true });
  }, [router.query.mensajes]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    if (ctx.viewAs) return undefined;
    const poll = () => api(`/api/campaigns/${encodeURIComponent(campaignId)}/messages`, { redirectOn401: false })
      .then(d => { UNREAD.set(campaignId, { n: d.unread, at: Date.now() }); if (alive) setUnread(d.unread); })
      .catch(() => {});
    // Al cambiar de página no se vuelve a preguntar si se preguntó hace poco.
    const known = UNREAD.get(campaignId);
    if (known) setUnread(known.n);
    if (!known || Date.now() - known.at > 20000) poll();
    const t = setInterval(poll, 60000);
    return () => { alive = false; clearInterval(t); };
  }, [campaignId, ctx.viewAs]);

  // En el combate, en el móvil, los botones flotantes taparían los de las tarjetas.
  const onCombat = router.pathname === '/c/[campaign]/combate';
  // El DM tiene ahí el panel de enemigos: los botones flotantes taparían sus tarjetas.
  // En el mapa del mundo, en el móvil, taparían la ficha del lugar.
  const onWorld = router.pathname === '/c/[campaign]/mundo';
  // En la vista de jugador no hay notas ni mensajes (son personales).
  const hideClass = ctx.viewAs ? 'ft-hide-all'
    : onCombat ? (ctx.isDM ? 'ft-hide-all' : 'ft-hide-mobile') : onWorld ? 'ft-hide-mobile' : undefined;

  return (
    <>
      <div className={hideClass}>
        <NotesButton onClick={() => { setNotesLoaded(true); setNotesOpen(true); }} onPointerEnter={() => import('./NotesPanel')} />
        <MessageButton onClick={() => setMessagesOpen(true)} unreadCount={unread} isDM={ctx.isDM} />
      </div>
      {notesLoaded && <NotesPanel campaignId={campaignId} isOpen={notesOpen} onClose={() => setNotesOpen(false)} />}
      {messagesLoaded && <Messenger
        campaignId={campaignId}
        me={ctx.me}
        members={ctx.members}
        isOpen={messagesOpen}
        onClose={() => setMessagesOpen(false)}
        onUnreadChange={setUnread}
        initialConversation={initialConversation}
      />}
      <ShowCenter ctx={ctx} />
      <ViewAsBar ctx={ctx} />
      <CombatToast campaignId={campaignId} isDM={ctx.isDM} />
    </>
  );
}

// children puede ser un nodo o una función (ctx) => nodo.
// requireDM: la página es solo para el DM (editor, nueva página).
export default function CampaignShell({ children, requireDM = false, searchTerm, onSearch }) {
  const router = useRouter();
  const campaignId = router.isReady && typeof router.query.campaign === 'string' ? router.query.campaign : null;
  const ctx = useCampaign(campaignId);

  if (!campaignId || ctx.status === 'loading') return <AppSkeleton />;

  if (ctx.status === 'error') {
    const notFound = ctx.error?.status === 404;
    return (
      <Screen>
        <div style={{ fontSize: '40px' }}>{notFound ? '🔒' : '⚠️'}</div>
        <div style={{ color: 'var(--text-1)', fontSize: '18px', fontWeight: 700 }}>
          {notFound ? 'No tienes acceso a esta campaña' : 'No se pudo cargar la campaña'}
        </div>
        {!notFound && <div style={{ color: 'var(--text-5)', fontSize: '13px' }}>{ctx.error?.message}</div>}
        <Link href="/campaigns" style={{ color: 'var(--accent-2)', fontSize: '14px' }}>Ir a mis campañas</Link>
      </Screen>
    );
  }

  return (
    <CampaignContext.Provider value={ctx}>
      <WikiLayout campaign={ctx.campaign} me={ctx.me} members={ctx.members} pages={ctx.pages} searchTerm={searchTerm} onSearch={onSearch}>
        {requireDM && !ctx.isDM ? (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-4)' }}>
            Solo el DM de la campaña puede ver esta página.
          </div>
        ) : typeof children === 'function' ? children(ctx) : children}
      </WikiLayout>
      <FloatingTools ctx={ctx} />
    </CampaignContext.Provider>
  );
}
