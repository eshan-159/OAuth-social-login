import { z } from 'zod';

const bool = (def: 'true' | 'false') =>
  z.enum(['true', 'false']).default(def).transform((v) => v === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  SERVER_URL: z.string().url(),
  CLIENT_URL: z.string().url(),
  // Comma-separated list of allowed browser origins. Defaults to CLIENT_URL.
  CORS_ORIGINS: z.string().optional(),

  DATABASE_URL: z.string().min(1),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_ISSUER: z.string().min(1).default('oauth-social-login'),
  JWT_AUDIENCE: z.string().min(1).default('oauth-social-login-web'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(15 * 60),
  REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(7 * 24 * 60 * 60),

  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GITHUB_CLIENT_ID: z.string().min(1),
  GITHUB_CLIENT_SECRET: z.string().min(1),

  COOKIE_SECURE: bool('true'),
  TRUST_PROXY: bool('false'),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().default(30),
});

export type Env = z.infer<typeof envSchema> & { corsOrigins: string[] };

/** Parse and validate the environment. Throws (without echoing values) if anything is missing. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n  ${issues.join('\n  ')}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === 'production' && /change[-_]?me/i.test(env.JWT_ACCESS_SECRET)) {
    throw new Error('Invalid environment configuration:\n  JWT_ACCESS_SECRET still has the placeholder value');
  }
  const corsOrigins = (env.CORS_ORIGINS ?? env.CLIENT_URL)
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
  return { ...env, corsOrigins };
}
