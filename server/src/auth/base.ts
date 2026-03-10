import { OAuthUserProfile } from '../models/types';

/**
 * Generic HTTP fetch helper for OAuth token exchanges and profile fetches.
 */
export async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`HTTP ${response.status}: ${text}`);
  }
  return response.json() as Promise<T>;
}

export interface OAuthProviderService {
  getAuthorizationUrl(state: string): string;
  exchangeCode(code: string): Promise<OAuthUserProfile>;
}
