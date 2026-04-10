'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

type MeResponse = {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
};

function serverUrl(): string {
  const url = process.env.NEXT_PUBLIC_SERVER_URL;
  return typeof url === 'string' ? url.replace(/\/$/, '') : '';
}

export default function DashboardPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const urls = useMemo(() => {
    const base = serverUrl();
    if (!base) {
      return { me: '', logout: '' };
    }
    return {
      me: `${base}/me`,
      logout: `${base}/logout`
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!urls.me) {
        router.replace('/login');
        return;
      }
      try {
        const res = await fetch(urls.me, { credentials: 'include', cache: 'no-store' });
        if (res.status === 401) {
          router.replace('/login');
          return;
        }
        if (!res.ok) {
          router.replace('/login');
          return;
        }
        const json = (await res.json()) as MeResponse;
        if (!cancelled) setMe(json);
      } catch {
        router.replace('/login');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router, urls.me]);

  async function onLogout() {
    try {
      if (urls.logout) {
        await fetch(urls.logout, { method: 'POST', credentials: 'include' });
      }
    } finally {
      router.replace('/login');
    }
  }

  if (loading) return <div className="card">Loading…</div>;
  if (!me) return null;

  return (
    <div className="card">
      <h1 className="h">Dashboard</h1>
      <p className="p">You’re signed in.</p>

      <div className="row">
        <div>
          <div className="small">User ID</div>
          <div>{me.id}</div>
        </div>
        <div>
          <div className="small">Email</div>
          <div>{me.email}</div>
        </div>
        <div>
          <div className="small">Name</div>
          <div>{me.name ?? '—'}</div>
        </div>
      </div>

      <div style={{ marginTop: 16 }}>
        <button onClick={onLogout}>Logout</button>
      </div>
    </div>
  );
}
