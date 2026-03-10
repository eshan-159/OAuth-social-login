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
}
