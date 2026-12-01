export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface User {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
  created_at: string;
}

export interface ConnectedProvider {
  provider: string;
  email: string;
  connectedAt: string;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

let csrfToken: string | null = null;

async function getCsrfToken(): Promise<string> {
  if (!csrfToken) {
    const res = await fetch(`${API_URL}/auth/csrf`, { credentials: 'include' });
    csrfToken = ((await res.json()) as { csrfToken: string }).csrfToken;
  }
  return csrfToken;
}

async function raw(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.method && init.method !== 'GET') {
    headers.set('x-csrf-token', await getCsrfToken());
  }
  return fetch(`${API_URL}${path}`, { ...init, headers, credentials: 'include' });
}

/** Calls the API with cookies; on a 401 it tries one refresh-token rotation and retries. */
async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res = await raw(path, init);
  if (res.status === 401 && path !== '/auth/refresh') {
    const refreshed = await raw('/auth/refresh', { method: 'POST' });
    if (refreshed.ok) res = await raw(path, init);
  }
  if (res.status === 403) csrfToken = null;
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(res.status, body.error || `HTTP ${res.status}`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const PROVIDERS = ['google', 'github'] as const;

export function getOAuthUrl(provider: (typeof PROVIDERS)[number]): string {
  return `${API_URL}/auth/${provider}`;
}

export function getMe(): Promise<{ user: User }> {
  return apiFetch('/auth/me');
}

export function getProfile(): Promise<{ user: User; connectedProviders: ConnectedProvider[] }> {
  return apiFetch('/user/profile');
}

export async function logout(): Promise<void> {
  await apiFetch('/auth/logout', { method: 'POST' });
  csrfToken = null;
}
