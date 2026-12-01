'use client';

import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import NavBar from '@/components/NavBar';

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-600 border-t-white" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen">
      <NavBar />
      <main className="mx-auto max-w-7xl px-6 py-12">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white">Dashboard</h1>
          <p className="mt-2 text-gray-400">Welcome back, {user.name || user.email}!</p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {/* User Info Card */}
          <div className="rounded-2xl border border-gray-800 bg-gray-900/50 p-6">
            <div className="mb-4 flex items-center gap-4">
              {user.avatar_url ? (
                <img src={user.avatar_url} alt="" className="h-12 w-12 rounded-full ring-2 ring-gray-700" />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-600 text-lg font-bold text-white">
                  {(user.name || user.email)[0].toUpperCase()}
                </div>
              )}
              <div>
                <p className="font-semibold text-white">{user.name || 'User'}</p>
                <p className="text-sm text-gray-400">{user.email}</p>
              </div>
            </div>
            <div className="border-t border-gray-800 pt-4">
              <p className="text-xs text-gray-500">
                Account created: {new Date(user.created_at).toLocaleDateString()}
              </p>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="rounded-2xl border border-gray-800 bg-gray-900/50 p-6">
            <h3 className="mb-4 text-lg font-semibold text-white">Quick Actions</h3>
            <div className="space-y-3">
              <a
                href="/profile"
                className="flex w-full items-center gap-3 rounded-lg bg-gray-800 px-4 py-3 text-sm text-gray-300 transition-colors hover:bg-gray-700 hover:text-white"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
                View Profile
              </a>
            </div>
          </div>

          {/* Status */}
          <div className="rounded-2xl border border-gray-800 bg-gray-900/50 p-6">
            <h3 className="mb-4 text-lg font-semibold text-white">Authentication</h3>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full bg-green-500" />
              <span className="text-sm text-gray-300">Authenticated</span>
            </div>
            <p className="mt-3 text-sm text-gray-500">
              Your session is active and secure.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
