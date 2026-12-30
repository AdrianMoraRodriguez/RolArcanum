// Todas las novedades de Arcanum (lib/changelog.js).

import { useEffect, useState } from 'react';
import AppHeader from '../components/AppHeader';
import { Card, Loading, font } from '../components/ui';
import { ReleaseList, useUpdates } from '../components/WhatsNew';
import { api } from '../lib/client';
import { RELEASES } from '../lib/changelog';

export default function NewsPage() {
  const [me, setMe] = useState(null);
  const updates = useUpdates();
  useEffect(() => { api('/api/me').then(setMe).catch(() => {}); }, []);
  if (!me) return <Loading />;
  return (
    <div style={{ minHeight: '100vh', fontFamily: font }}>
      <AppHeader username={me.username} avatarUrl={me.avatarUrl} title="Novedades" />
      <main style={{ maxWidth: '720px', margin: '0 auto', padding: '36px 24px' }}>
        <h1 style={{ color: 'var(--text-1)', fontSize: '26px', fontWeight: 700, margin: '0 0 18px' }}>✨ Novedades</h1>
        <Card>
          <ReleaseList releases={RELEASES} isDM={updates?.isDM} />
        </Card>
      </main>
    </div>
  );
}
