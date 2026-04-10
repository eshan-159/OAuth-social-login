import dotenv from 'dotenv';
import { loadEnv } from './config';
import { createApp } from './app';
import { logger } from './logger';

dotenv.config();

const env = loadEnv(process.env);

const app = createApp(env);

app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'server started');
});
