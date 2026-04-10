<<<<<<< HEAD
import { URLSearchParams } from 'url';
import type { Env } from '../config';
import { logger } from '../logger';

export type GoogleProfile = {
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
};

export function googleAuthUrl(env: Env, state: string, codeChallenge: string): string {
  const redirectUri = `${env.SERVER_URL}/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256'
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function fetchGoogleProfile(env: Env, code: string, codeVerifier: string): Promise<GoogleProfile> {
  const redirectUri = `${env.SERVER_URL}/auth/google/callback`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      code_verifier: codeVerifier
    })
  });

  if (!tokenRes.ok) {
    const text = await tokenRes.text().catch(() => '');
    logger.warn({ status: tokenRes.status, text }, 'google token exchange failed');
    throw new Error('OAuth token exchange failed');
  }

  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  const accessToken = tokenJson.access_token;
  if (!accessToken) throw new Error('OAuth token exchange failed');

  const userinfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: {
      authorization: `Bearer ${accessToken}`
    }
  });

  if (!userinfoRes.ok) {
    const text = await userinfoRes.text().catch(() => '');
    logger.warn({ status: userinfoRes.status, text }, 'google userinfo fetch failed');
    throw new Error('OAuth profile fetch failed');
  }

  const userinfo = (await userinfoRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  return {
    providerUserId: String(userinfo.sub ?? ''),
    email: String(userinfo.email ?? ''),
    emailVerified: Boolean(userinfo.email_verified),
    name: typeof userinfo.name === 'string' ? userinfo.name : null
  };
=======
import { config } from '../config';
import { OAuthUserProfile } from '../models/types';
import { OAuthProviderService, fetchJson } from './base';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';

interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
}

interface GoogleUserInfo {
  id: string;
  email: string;
  name: string;
  picture: string;
}

export class GoogleOAuthService implements OAuthProviderService {
  getAuthorizationUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: config.oauth.google.clientId,
      redirect_uri: config.oauth.google.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      access_type: 'offline',
      prompt: 'consent',
    });
    return `${GOOGLE_AUTH_URL}?${params.toString()}`;
  }

  async exchangeCode(code: string): Promise<OAuthUserProfile> {
    const tokenData = await fetchJson<GoogleTokenResponse>(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.oauth.google.clientId,
        client_secret: config.oauth.google.clientSecret,
        redirect_uri: config.oauth.google.redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });

    const userInfo = await fetchJson<GoogleUserInfo>(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    return {
      provider: 'google',
      providerUserId: userInfo.id,
      email: userInfo.email,
      name: userInfo.name,
      avatar: userInfo.picture,
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      tokenExpiresAt: new Date(Date.now() + tokenData.expires_in * 1000),
      rawProfile: userInfo as unknown as Record<string, unknown>,
    };
  }
>>>>>>> 6c3e1ec99cbab49f10d6c43302f53a9827c48357
}
