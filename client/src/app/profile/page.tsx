'use client';

import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import NavBar from '@/components/NavBar';
import { getProfile, ConnectedProvider } from '@/lib/api';

const PROVIDER_LABELS: Record<string, { name: string; color: string }> = {
  google: { name: 'Google', color: 'bg-red-500/20 text-red-400' },
  github: { name: 'GitHub', color: 'bg-gray-500/20 text-gray-300' },
  facebook: { name: 'Facebook', color: 'bg-blue-500/20 text-blue-400' },
  apple: { name: 'Apple', color: 'bg-gray-500/20 text-gray-300' },
  microsoft: { name: 'Microsoft', color: 'bg-cyan-500/20 text-cyan-400' },
};

export default function ProfilePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [providers, setProviders] = useState<ConnectedProvider[]>([]);
  const [profileLoading, setProfileLoading] = useState(true);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      getProfile()
        .then((data) => setProviders(data.connectedProviders))
        .catch(() => {})
        .finally(() => setProfileLoading(false));
    }
  }, [user]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-600 border-t-white" />
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <NavBar />
      <main className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="mb-8 text-3xl font-bold text-white">Profile</h1>

        {/* User Details */}
        <div className="mb-8 rounded-2xl border border-gray-800 bg-gray-900/50 p-8">
          <div className="flex items-center gap-6">
            {user.avatar ? (
              <img src={user.avatar} alt="" className="h-20 w-20 rounded-full ring-2 ring-gray-700" />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-indigo-600 text-2xl font-bold text-white">
                {(user.name || user.email)[0].toUpperCase()}
              </div>
            )}
            <div>
              <h2 className="text-2xl font-bold text-white">{user.name || 'User'}</h2>
              <p className="text-gray-400">{user.email}</p>
              <p className="mt-1 text-sm text-gray-500">
                Member since {new Date(user.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </p>
            </div>
          </div>
        </div>

        {/* Connected Providers */}
        <div className="rounded-2xl border border-gray-800 bg-gray-900/50 p-8">
          <h3 className="mb-6 text-xl font-semibold text-white">Connected Accounts</h3>
          {profileLoading ? (
            <div className="flex justify-center py-4">
              <div className="h-6 w-6 animate-spin rounded-full border-4 border-gray-600 border-t-white" />
            </div>
          ) : providers.length > 0 ? (
            <div className="space-y-3">
              {providers.map((p) => {
                const label = PROVIDER_LABELS[p.provider] || { name: p.provider, color: 'bg-gray-500/20 text-gray-300' };
                return (
                  <div
                    key={p.provider}
                    className="flex items-center justify-between rounded-lg bg-gray-800/50 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className={`rounded-full px-3 py-1 text-xs font-medium ${label.color}`}>
                        {label.name}
                      </span>
                    </div>
                    <span className="text-xs text-gray-500">
                      Connected {new Date(p.connectedAt).toLocaleDateString()}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-gray-500">No connected providers found.</p>
          )}
        </div>
      </main>
    </div>
  );
}
