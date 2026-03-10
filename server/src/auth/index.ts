import { OAuthProvider } from '../models/types';
import { OAuthProviderService } from './base';
import { GoogleOAuthService } from './google';
import { GitHubOAuthService } from './github';
import { FacebookOAuthService } from './facebook';
import { AppleOAuthService } from './apple';
import { MicrosoftOAuthService } from './microsoft';

const providers: Record<OAuthProvider, OAuthProviderService> = {
  google: new GoogleOAuthService(),
  github: new GitHubOAuthService(),
  facebook: new FacebookOAuthService(),
  apple: new AppleOAuthService(),
  microsoft: new MicrosoftOAuthService(),
};

export function getOAuthProvider(provider: OAuthProvider): OAuthProviderService {
  const service = providers[provider];
  if (!service) {
    throw new Error(`Unsupported OAuth provider: ${provider}`);
  }
  return service;
}

export const SUPPORTED_PROVIDERS: OAuthProvider[] = ['google', 'github', 'facebook', 'apple', 'microsoft'];
