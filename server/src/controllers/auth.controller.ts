import type { Request, Response } from 'express';
import type { Pool } from 'pg';
import type { Env } from '../config';
import type { Logger } from '../logger';
import { clearSessionCookies, COOKIES, oauthTempCookie, setSessionCookies } from '../services/cookies';
import { codeChallengeS256, generateCodeVerifier, generateState, timingSafeEqual } from '../services/pkce';
import { isProvider, type OAuthProvider, type ProviderName, PROVIDERS } from '../services/providers';
import { issueTokens, revokeFamilyOf, rotateRefreshToken } from '../services/tokens.service';
import { findOrCreateUser, getUser } from '../services/users.service';

export interface AuthDeps {
  env: Env;
  pool: Pool;
  logger: Logger;
  providers: Record<ProviderName, OAuthProvider>;
}

export function authController({ env, pool, logger, providers }: AuthDeps) {
  const fail = (res: Response, reason: string) =>
    res.redirect(`${env.CLIENT_URL}/auth/callback?error=${encodeURIComponent(reason)}`);

  return {
    listProviders(_req: Request, res: Response) {
      res.json({ providers: PROVIDERS.map((p) => ({ name: p, authUrl: `${env.SERVER_URL}/auth/${p}` })) });
    },

    /** GET /auth/:provider — start the flow: state + PKCE verifier in short-lived httpOnly cookies. */
    start(req: Request, res: Response) {
      const provider = String(req.params.provider);
      if (!isProvider(provider)) return res.status(404).json({ error: 'unknown_provider' });
      const state = generateState();
      const verifier = generateCodeVerifier();
      res.cookie(COOKIES.state(provider), state, oauthTempCookie(env));
      res.cookie(COOKIES.verifier(provider), verifier, oauthTempCookie(env));
      logger.info({ provider }, 'oauth start');
      return res.redirect(providers[provider].authorizationUrl(state, codeChallengeS256(verifier)));
    },

    /** GET /auth/:provider/callback */
    async callback(req: Request, res: Response) {
      const provider = String(req.params.provider);
      if (!isProvider(provider)) return res.status(404).json({ error: 'unknown_provider' });

      const state = typeof req.query.state === 'string' ? req.query.state : '';
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const stateCookie = req.cookies?.[COOKIES.state(provider)] as string | undefined;
      const verifier = req.cookies?.[COOKIES.verifier(provider)] as string | undefined;
      res.clearCookie(COOKIES.state(provider), oauthTempCookie(env));
      res.clearCookie(COOKIES.verifier(provider), oauthTempCookie(env));

      if (typeof req.query.error === 'string') return fail(res, 'access_denied');
      if (!state || !code || !stateCookie || !verifier || !timingSafeEqual(state, stateCookie)) {
        logger.warn({ provider }, 'oauth state mismatch or missing parameters');
        return fail(res, 'invalid_state');
      }

      try {
        const profile = await providers[provider].fetchProfile(code, verifier);
        if (!profile.emailVerified || !profile.email) {
          logger.warn({ provider }, 'provider email not verified');
          return fail(res, 'email_not_verified');
        }
        const user = await findOrCreateUser(pool, profile);
        const tokens = await issueTokens(pool, env, { sub: user.id, email: user.email });
        setSessionCookies(res, env, tokens.accessToken, tokens.refreshToken);
        logger.info({ provider, userId: user.id }, 'login success');
        return res.redirect(`${env.CLIENT_URL}/auth/callback?success=1`);
      } catch (err) {
        logger.error({ err, provider }, 'oauth callback failed');
        return fail(res, 'oauth_failed');
      }
    },

    /** POST /auth/refresh — rotate the refresh token. */
    async refresh(req: Request, res: Response) {
      const presented = req.cookies?.[COOKIES.refresh] as string | undefined;
      if (!presented) return res.status(401).json({ error: 'no_refresh_token' });
      const result = await rotateRefreshToken(pool, env, presented);
      if (!result.ok) {
        if (result.reason === 'reused') logger.warn('refresh token reuse detected; family revoked');
        clearSessionCookies(res, env);
        return res.status(401).json({ error: `refresh_${result.reason}` });
      }
      setSessionCookies(res, env, result.tokens.accessToken, result.tokens.refreshToken);
      return res.json({ ok: true });
    },

    /** POST /auth/logout — revoke the whole refresh family and clear cookies. */
    async logout(req: Request, res: Response) {
      const presented = req.cookies?.[COOKIES.refresh] as string | undefined;
      if (presented) await revokeFamilyOf(pool, presented);
      clearSessionCookies(res, env);
      return res.status(204).end();
    },

    /** GET /auth/me */
    async me(req: Request, res: Response) {
      const user = await getUser(pool, req.auth!.sub);
      if (!user) return res.status(401).json({ error: 'unauthenticated' });
      return res.json({ user });
    },
  };
}
