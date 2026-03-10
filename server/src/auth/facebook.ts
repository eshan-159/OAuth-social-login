import { config } from '../config';
import { OAuthUserProfile } from '../models/types';
import { OAuthProviderService, fetchJson } from './base';

const FB_AUTH_URL = 'https://www.facebook.com/v19.0/dialog/oauth';
const FB_TOKEN_URL = 'https://graph.facebook.com/v19.0/oauth/access_token';
const FB_USER_URL = 'https://graph.facebook.com/v19.0/me';

interface FacebookTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

interface FacebookUser {
  id: string;
  name: string;
  email: string;
  picture: {
    data: {
      url: string;
    };
  };
}

export class FacebookOAuthService implements OAuthProviderService {
  getAuthorizationUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: config.oauth.facebook.clientId,
      redirect_uri: config.oauth.facebook.redirectUri,
      response_type: 'code',
      scope: 'email public_profile',
      state,
    });
    return `${FB_AUTH_URL}?${params.toString()}`;
  }

  async exchangeCode(code: string): Promise<OAuthUserProfile> {
    const tokenData = await fetchJson<FacebookTokenResponse>(FB_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.oauth.facebook.clientId,
        client_secret: config.oauth.facebook.clientSecret,
        redirect_uri: config.oauth.facebook.redirectUri,
      }).toString(),
    });

    const params = new URLSearchParams({
      fields: 'id,name,email,picture.type(large)',
      access_token: tokenData.access_token,
    });

    const userInfo = await fetchJson<FacebookUser>(`${FB_USER_URL}?${params.toString()}`);

    return {
      provider: 'facebook',
      providerUserId: userInfo.id,
      email: userInfo.email,
      name: userInfo.name,
      avatar: userInfo.picture?.data?.url || null,
      accessToken: tokenData.access_token,
      tokenExpiresAt: new Date(Date.now() + tokenData.expires_in * 1000),
      rawProfile: userInfo as unknown as Record<string, unknown>,
    };
  }
}
