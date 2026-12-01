import dotenv from 'dotenv';
import { createApp } from './app';
import { loadEnv } from './config';
import { createPool } from './db/pool';
import { createLogger } from './logger';

dotenv.config();

let env;
try {
  env = loadEnv();
} catch (err) {
  // Fail fast; the message lists missing/invalid keys, never their values.
  console.error((err as Error).message);
  process.exit(1);
}

const logger = createLogger(env.LOG_LEVEL);
const pool = createPool(env.DATABASE_URL);
const server = createApp({ env, pool, logger }).listen(env.PORT, () => {
  logger.info({ port: env.PORT, origins: env.corsOrigins }, 'server started');
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    server.close(() => pool.end().finally(() => process.exit(0)));
  });
}
