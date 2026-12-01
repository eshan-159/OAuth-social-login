import type { Env } from '../../config';
import { type OAuthProvider, type ProviderProfile, ProviderError, readJson } from './types';

export const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

export function googleProvider(env: Env): OAuthProvider {
  const redirectUri = `${env.SERVER_URL}/auth/google/callback`;
  return {
    name: 'google',
    authorizationUrl(state, codeChallenge) {
      const p = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        prompt: 'select_account',
      });
      return `${GOOGLE_AUTH_URL}?${p}`;
    },
    async fetchProfile(code, codeVerifier): Promise<ProviderProfile> {
      const token = await readJson<{ access_token?: string }>(
        await fetch(GOOGLE_TOKEN_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
          body: new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            code_verifier: codeVerifier,
            client_id: env.GOOGLE_CLIENT_ID,
            client_secret: env.GOOGLE_CLIENT_SECRET,
            redirect_uri: redirectUri,
          }),
        }),
        'google token exchange',
      );
      if (!token.access_token) throw new ProviderError('google token exchange returned no access_token');

      const info = await readJson<{ sub?: string; email?: string; email_verified?: boolean; name?: string; picture?: string }>(
        await fetch(GOOGLE_USERINFO_URL, { headers: { authorization: `Bearer ${token.access_token}` } }),
        'google userinfo',
      );
      if (!info.sub || !info.email) throw new ProviderError('google profile is missing sub or email');
      return {
        provider: 'google',
        providerUserId: info.sub,
        email: info.email,
        emailVerified: info.email_verified === true,
        name: info.name ?? null,
        avatarUrl: info.picture ?? null,
      };
    },
  };
}
