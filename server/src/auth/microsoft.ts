import { config } from '../config';
import { OAuthUserProfile } from '../models/types';
import { OAuthProviderService, fetchJson } from './base';

const MS_AUTH_URL = `https://login.microsoftonline.com/${config.oauth.microsoft.tenantId}/oauth2/v2.0/authorize`;
const MS_TOKEN_URL = `https://login.microsoftonline.com/${config.oauth.microsoft.tenantId}/oauth2/v2.0/token`;
const MS_USER_URL = 'https://graph.microsoft.com/v1.0/me';

interface MicrosoftTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
}

interface MicrosoftUser {
  id: string;
  displayName: string;
  mail: string | null;
  userPrincipalName: string;
}

export class MicrosoftOAuthService implements OAuthProviderService {
  getAuthorizationUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: config.oauth.microsoft.clientId,
      redirect_uri: config.oauth.microsoft.redirectUri,
      response_type: 'code',
      scope: 'openid email profile User.Read',
      state,
      response_mode: 'query',
    });
    return `${MS_AUTH_URL}?${params.toString()}`;
  }

  async exchangeCode(code: string): Promise<OAuthUserProfile> {
    const tokenData = await fetchJson<MicrosoftTokenResponse>(MS_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.oauth.microsoft.clientId,
        client_secret: config.oauth.microsoft.clientSecret,
        redirect_uri: config.oauth.microsoft.redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });

    const userInfo = await fetchJson<MicrosoftUser>(MS_USER_URL, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    const email = userInfo.mail || userInfo.userPrincipalName;

    return {
      provider: 'microsoft',
      providerUserId: userInfo.id,
      email,
      name: userInfo.displayName,
      avatar: null, // Microsoft Graph photo requires separate request
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      tokenExpiresAt: new Date(Date.now() + tokenData.expires_in * 1000),
      rawProfile: userInfo as unknown as Record<string, unknown>,
    };
  }
}
