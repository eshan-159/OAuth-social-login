const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface User {
  id: string;
  email: string;
  name: string | null;
  avatar: string | null;
  created_at: string;
}

export interface ConnectedProvider {
  provider: string;
  connectedAt: string;
}

export interface AuthResponse {
  user: User;
}

export interface ProfileResponse {
  user: User;
  connectedProviders: ConnectedProvider[];
}

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(body.error || `HTTP ${res.status}`);
  }

  return res.json();
}

export function getOAuthUrl(provider: string): string {
  return `${API_URL}/auth/${provider}`;
}

export async function getMe(): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/auth/me');
}

export async function getProfile(): Promise<ProfileResponse> {
  return apiFetch<ProfileResponse>('/user/profile');
}

export async function logout(): Promise<void> {
  await apiFetch('/auth/logout', { method: 'POST' });
}

export async function refreshToken(): Promise<{ accessToken: string }> {
  return apiFetch('/auth/refresh-token', { method: 'POST' });
}
