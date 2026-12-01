import type { Env } from '../../config';
import { type OAuthProvider, type ProviderProfile, ProviderError, readJson } from './types';

export const GITHUB_AUTH_URL = 'https://github.com/login/oauth/authorize';
export const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
export const GITHUB_USER_URL = 'https://api.github.com/user';
export const GITHUB_EMAILS_URL = 'https://api.github.com/user/emails';

export function githubProvider(env: Env): OAuthProvider {
  const redirectUri = `${env.SERVER_URL}/auth/github/callback`;
  return {
    name: 'github',
    authorizationUrl(state, codeChallenge) {
      const p = new URLSearchParams({
        client_id: env.GITHUB_CLIENT_ID,
        redirect_uri: redirectUri,
        scope: 'read:user user:email',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        allow_signup: 'true',
      });
      return `${GITHUB_AUTH_URL}?${p}`;
    },
    async fetchProfile(code, codeVerifier): Promise<ProviderProfile> {
      const token = await readJson<{ access_token?: string; error?: string }>(
        await fetch(GITHUB_TOKEN_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
          body: new URLSearchParams({
            client_id: env.GITHUB_CLIENT_ID,
            client_secret: env.GITHUB_CLIENT_SECRET,
            code,
            code_verifier: codeVerifier,
            redirect_uri: redirectUri,
          }),
        }),
        'github token exchange',
      );
      // GitHub reports errors with HTTP 200 and an `error` field.
      if (!token.access_token) throw new ProviderError(`github token exchange failed: ${token.error ?? 'no access_token'}`);

      const headers = {
        authorization: `Bearer ${token.access_token}`,
        accept: 'application/vnd.github+json',
        'user-agent': 'oauth-social-login',
      };
      const user = await readJson<{ id?: number; login?: string; name?: string | null; avatar_url?: string }>(
        await fetch(GITHUB_USER_URL, { headers }),
        'github user',
      );
      const emails = await readJson<Array<{ email: string; primary: boolean; verified: boolean }>>(
        await fetch(GITHUB_EMAILS_URL, { headers }),
        'github emails',
      );
      if (user.id === undefined) throw new ProviderError('github profile is missing id');
      // Only the primary *verified* address is trusted.
      const primary = emails.find((e) => e.primary && e.verified);
      return {
        provider: 'github',
        providerUserId: String(user.id),
        email: primary?.email ?? '',
        emailVerified: Boolean(primary),
        name: user.name ?? user.login ?? null,
        avatarUrl: user.avatar_url ?? null,
      };
    },
  };
}
