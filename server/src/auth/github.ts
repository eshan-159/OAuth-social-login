<<<<<<< HEAD
import { URLSearchParams } from 'url';
import type { Env } from '../config';
import { logger } from '../logger';

export type GitHubProfile = {
  providerUserId: string;
  email: string;
  emailVerified: true;
  name: string | null;
};

export function githubAuthUrl(env: Env, state: string, codeChallenge: string): string {
  const redirectUri = `${env.SERVER_URL}/auth/github/callback`;
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: redirectUri,
    scope: 'read:user user:email',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256'
  });
  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

async function exchangeGitHubCode(env: Env, code: string, codeVerifier: string): Promise<string> {
  const redirectUri = `${env.SERVER_URL}/auth/github/callback`;

  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier
    })
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    logger.warn({ status: res.status, text }, 'github token exchange failed');
    throw new Error('OAuth token exchange failed');
  }

  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) throw new Error('OAuth token exchange failed');
  return json.access_token;
}

async function fetchGitHubUser(accessToken: string): Promise<{ id: number; name: string | null; email: string | null }> {
  const res = await fetch('https://api.github.com/user', {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${accessToken}`,
      'user-agent': 'auth2'
    }
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    logger.warn({ status: res.status, text }, 'github user fetch failed');
    throw new Error('OAuth profile fetch failed');
  }

  const json = (await res.json()) as { id?: number; name?: string; email?: string | null; login?: string };
  const name = typeof json.name === 'string' ? json.name : typeof json.login === 'string' ? json.login : null;
  return {
    id: Number(json.id),
    name,
    email: typeof json.email === 'string' ? json.email : null
  };
}

async function fetchPrimaryVerifiedEmail(accessToken: string): Promise<string | null> {
  const res = await fetch('https://api.github.com/user/emails', {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${accessToken}`,
      'user-agent': 'auth2'
    }
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    logger.warn({ status: res.status, text }, 'github emails fetch failed');
    throw new Error('OAuth profile fetch failed');
  }

  const emails = (await res.json()) as Array<{ email: string; primary: boolean; verified: boolean }>;
  const primaryVerified = emails.find((e) => e.primary === true && e.verified === true);
  return primaryVerified?.email ?? null;
}

export async function fetchGitHubProfile(env: Env, code: string, codeVerifier: string): Promise<GitHubProfile> {
  const accessToken = await exchangeGitHubCode(env, code, codeVerifier);
  const user = await fetchGitHubUser(accessToken);

  // Per requirements: use ONLY primary + verified email.
  const email = await fetchPrimaryVerifiedEmail(accessToken);
  if (!email) {
    throw new Error('Verified email required');
  }

  return {
    providerUserId: String(user.id),
    email,
    emailVerified: true,
    name: user.name
  };
=======
import { config } from '../config';
import { OAuthUserProfile } from '../models/types';
import { OAuthProviderService, fetchJson } from './base';

const GITHUB_AUTH_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_USER_URL = 'https://api.github.com/user';
const GITHUB_EMAILS_URL = 'https://api.github.com/user/emails';

interface GitHubTokenResponse {
  access_token: string;
  token_type: string;
  scope: string;
}

interface GitHubUser {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string;
  email: string | null;
}

interface GitHubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
}

export class GitHubOAuthService implements OAuthProviderService {
  getAuthorizationUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: config.oauth.github.clientId,
      redirect_uri: config.oauth.github.redirectUri,
      scope: 'read:user user:email',
      state,
    });
    return `${GITHUB_AUTH_URL}?${params.toString()}`;
  }

  async exchangeCode(code: string): Promise<OAuthUserProfile> {
    const tokenData = await fetchJson<GitHubTokenResponse>(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_id: config.oauth.github.clientId,
        client_secret: config.oauth.github.clientSecret,
        code,
        redirect_uri: config.oauth.github.redirectUri,
      }),
    });

    const headers = {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/json',
    };

    const userInfo = await fetchJson<GitHubUser>(GITHUB_USER_URL, { headers });

    // Fetch primary email if not in profile
    let email = userInfo.email;
    if (!email) {
      const emails = await fetchJson<GitHubEmail[]>(GITHUB_EMAILS_URL, { headers });
      const primary = emails.find(e => e.primary && e.verified);
      email = primary?.email || emails[0]?.email || '';
    }

    return {
      provider: 'github',
      providerUserId: String(userInfo.id),
      email,
      name: userInfo.name || userInfo.login,
      avatar: userInfo.avatar_url,
      accessToken: tokenData.access_token,
      rawProfile: userInfo as unknown as Record<string, unknown>,
    };
  }
>>>>>>> 6c3e1ec99cbab49f10d6c43302f53a9827c48357
}
