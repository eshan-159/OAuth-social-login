import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { OAuthUserProfile } from '../models/types';
import { OAuthProviderService, fetchJson } from './base';

const APPLE_AUTH_URL = 'https://appleid.apple.com/auth/authorize';
const APPLE_TOKEN_URL = 'https://appleid.apple.com/auth/token';

interface AppleTokenResponse {
  access_token: string;
  refresh_token: string;
  id_token: string;
  token_type: string;
  expires_in: number;
}

interface AppleIdTokenPayload {
  sub: string;
  email: string;
  email_verified: boolean;
}

function generateClientSecret(): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: config.oauth.apple.teamId,
    iat: now,
    exp: now + 15777000, // ~6 months
    aud: 'https://appleid.apple.com',
    sub: config.oauth.apple.clientId,
  };

  return jwt.sign(payload, config.oauth.apple.privateKey.replace(/\\n/g, '\n'), {
    algorithm: 'ES256',
    keyid: config.oauth.apple.keyId,
  });
}

export class AppleOAuthService implements OAuthProviderService {
  getAuthorizationUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: config.oauth.apple.clientId,
      redirect_uri: config.oauth.apple.redirectUri,
      response_type: 'code',
      scope: 'name email',
      state,
      response_mode: 'form_post',
    });
    return `${APPLE_AUTH_URL}?${params.toString()}`;
  }

  async exchangeCode(code: string): Promise<OAuthUserProfile> {
    const clientSecret = generateClientSecret();

    const tokenData = await fetchJson<AppleTokenResponse>(APPLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.oauth.apple.clientId,
        client_secret: clientSecret,
        redirect_uri: config.oauth.apple.redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });

    // Decode the id_token (Apple returns user info in JWT)
    const decoded = jwt.decode(tokenData.id_token) as AppleIdTokenPayload;

    return {
      provider: 'apple',
      providerUserId: decoded.sub,
      email: decoded.email,
      name: null, // Apple only sends name on first auth, handled via form_post
      avatar: null,
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      tokenExpiresAt: new Date(Date.now() + tokenData.expires_in * 1000),
      rawProfile: decoded as unknown as Record<string, unknown>,
    };
  }
}
