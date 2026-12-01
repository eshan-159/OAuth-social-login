export type ProviderName = 'google' | 'github';
export const PROVIDERS: ProviderName[] = ['google', 'github'];

export function isProvider(p: string): p is ProviderName {
  return (PROVIDERS as string[]).includes(p);
}

export interface ProviderProfile {
  provider: ProviderName;
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  avatarUrl: string | null;
}

export interface OAuthProvider {
  name: ProviderName;
  authorizationUrl(state: string, codeChallenge: string): string;
  /** Exchange the authorization code (with the PKCE verifier) and fetch the user's profile. */
  fetchProfile(code: string, codeVerifier: string): Promise<ProviderProfile>;
}

export class ProviderError extends Error {}

export async function readJson<T>(res: Response, what: string): Promise<T> {
  if (!res.ok) throw new ProviderError(`${what} failed with HTTP ${res.status}`);
  return (await res.json()) as T;
}
