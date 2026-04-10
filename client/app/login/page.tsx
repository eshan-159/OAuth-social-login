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

export default function LoginPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const urls = useMemo(() => {
    const base = serverUrl();
    if (!base) {
      return { google: '', github: '', me: '' };
    }
    return {
      google: `${base}/auth/google`,
      github: `${base}/auth/github`,
      me: `${base}/me`
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!urls.me) {
        if (!cancelled) {
          setMessage('Misconfigured client: NEXT_PUBLIC_SERVER_URL is missing.');
          setChecking(false);
        }
        return;
      }
      try {
        const res = await fetch(urls.me, { credentials: 'include', cache: 'no-store' });
        if (res.ok) {
          const _me = (await res.json()) as MeResponse;
          if (!cancelled) router.replace('/dashboard');
          return;
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router, urls.me]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get('error');
    if (!error) return;
    setMessage('Login failed. Please try again.');
  }, []);

  if (checking) {
    return <div className="card">Checking session…</div>;
  }

  return (
    <div className="card">
      <h1 className="h">Sign in</h1>
      <p className="p">Use Google or GitHub to continue.</p>
      {message ? <p className="p">{message}</p> : null}
      <div className="row">
        <button disabled={!urls.google} onClick={() => (window.location.href = urls.google)}>
          Continue with Google
        </button>
        <button disabled={!urls.github} onClick={() => (window.location.href = urls.github)}>
          Continue with GitHub
        </button>
      </div>
      <p className="small" style={{ marginTop: 16 }}>
        You will be redirected to the provider and back.
      </p>
    </div>
  );
}
