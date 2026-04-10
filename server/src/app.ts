import express from 'express';
<<<<<<< HEAD
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import { randomUUID } from 'crypto';
import type { IncomingMessage, ServerResponse } from 'http';
import type { Env } from './config';
import { logger } from './logger';
import { startOAuth, oauthCallback, me, logout } from './auth/handlers';

export function createApp(env: Env) {
  const app = express();

  if (env.TRUST_PROXY) {
    app.set('trust proxy', 1);
  }

  app.disable('x-powered-by');

  app.use(
    pinoHttp({
      logger,
      genReqId: (req: IncomingMessage, res: ServerResponse) => {
        const existing = (req.headers as Record<string, unknown>)['x-request-id'];
        const id = typeof existing === 'string' ? existing : undefined;
        const reqId = id ?? randomUUID();
        res.setHeader('x-request-id', reqId);
        return reqId;
      }
    })
  );

  app.use(helmet());

  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
      methods: ['GET', 'POST'],
      allowedHeaders: ['content-type', 'x-request-id']
    })
  );

  app.use(cookieParser());

  const windowMs = env.RATE_LIMIT_WINDOW_MS;
  app.use(
    rateLimit({
      windowMs,
      max: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false
    })
  );

  const authLimiter = rateLimit({
    windowMs,
    max: env.RATE_LIMIT_AUTH_MAX,
    standardHeaders: true,
    legacyHeaders: false
  });

  app.get('/auth/google', authLimiter, startOAuth(env, 'google'));
  app.get('/auth/google/callback', authLimiter, oauthCallback(env, 'google'));
  app.get('/auth/github', authLimiter, startOAuth(env, 'github'));
  app.get('/auth/github/callback', authLimiter, oauthCallback(env, 'github'));

  app.get('/me', me.bind(null, env));
  app.post('/logout', logout(env));

  // Generic error handler (no leakage)
  app.use((_req, res) => {
    res.status(404).json({ error: 'not_found' });
  });

  return app;
}
=======
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import routes from './routes';
import { errorHandler, notFoundHandler } from './middleware/error';

const app = express();

// Security headers
app.use(helmet());

// CORS
app.use(cors({
  origin: config.clientUrl,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});
app.use(limiter);

// Auth-specific stricter rate limit
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts, please try again later' },
});
app.use('/auth', authLimiter);

// Body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Trust proxy in production (for rate limiting behind reverse proxy)
if (config.env === 'production') {
  app.set('trust proxy', 1);
}

// Routes
app.use('/', routes);

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

// Start server
app.listen(config.port, () => {
  console.log(`OAuth Aggregator server running on port ${config.port}`);
  console.log(`Environment: ${config.env}`);
  console.log(`Client URL: ${config.clientUrl}`);
});

export default app;
>>>>>>> 6c3e1ec99cbab49f10d6c43302f53a9827c48357
