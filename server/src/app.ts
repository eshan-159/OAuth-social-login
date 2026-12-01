import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import type { Pool } from 'pg';
import pinoHttp from 'pino-http';
import type { Env } from './config';
import type { Logger } from './logger';
import { errorHandler, notFound } from './middleware/error';
import { buildRoutes } from './routes';
import { createProviders, type OAuthProvider, type ProviderName } from './services/providers';

export interface AppDeps {
  env: Env;
  pool: Pool;
  logger: Logger;
  providers?: Record<ProviderName, OAuthProvider>;
}

export function createApp({ env, pool, logger, providers = createProviders(env) }: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY) app.set('trust proxy', 1);

  app.use(pinoHttp({ logger, autoLogging: env.NODE_ENV !== 'test' }));
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || env.corsOrigins.includes(origin)),
      credentials: true,
      methods: ['GET', 'POST'],
      allowedHeaders: ['content-type', 'x-csrf-token', 'authorization'],
    }),
  );
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());

  const limiterOpts = { windowMs: env.RATE_LIMIT_WINDOW_MS, standardHeaders: 'draft-7' as const, legacyHeaders: false };
  app.use(rateLimit({ ...limiterOpts, limit: env.RATE_LIMIT_MAX, message: { error: 'rate_limited' } }));
  const authLimiter = rateLimit({ ...limiterOpts, limit: env.RATE_LIMIT_AUTH_MAX, message: { error: 'rate_limited' } });

  app.use(buildRoutes({ env, pool, logger, providers }, authLimiter));
  app.use(notFound);
  app.use(errorHandler(logger));
  return app;
}
