import { z, type ZodIssue } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.string().optional().default('development'),
  PORT: z.coerce.number().int().positive().default(4000),

  SERVER_URL: z.string().url(),
  CLIENT_URL: z.string().url(),

  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GITHUB_CLIENT_ID: z.string().min(1),
  GITHUB_CLIENT_SECRET: z.string().min(1),

  DATABASE_URL: z.string().min(1),

  JWT_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().min(1).default('auth2'),
  JWT_AUDIENCE: z.string().min(1).default('auth2-web'),
  SESSION_COOKIE_NAME: z.string().min(1).default('session'),
  SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 24 * 7),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .default('true')
    .transform((v: 'true' | 'false') => v === 'true'),

  TRUST_PROXY: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v: 'true' | 'false') => v === 'true'),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(200),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().default(30)
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(processEnv: NodeJS.ProcessEnv): Env {
  const parsed = envSchema.safeParse(processEnv);
  if (!parsed.success) {
    // Avoid leaking secrets; just print the Zod path + message.
    const issues = parsed.error.issues.map((i: ZodIssue) => ({ path: i.path.join('.'), message: i.message }));
    // eslint-disable-next-line no-console
    console.error('Invalid environment configuration', issues);
    throw new Error('Invalid environment configuration');
  }
  return parsed.data;
}
