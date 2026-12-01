import type { Env } from '../../config';
import { githubProvider } from './github';
import { googleProvider } from './google';
import type { OAuthProvider, ProviderName } from './types';

export * from './types';

export function createProviders(env: Env): Record<ProviderName, OAuthProvider> {
  return { google: googleProvider(env), github: githubProvider(env) };
}
