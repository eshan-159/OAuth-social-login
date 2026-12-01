import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config';
import { baseEnv } from './helpers';

describe('env validation', () => {
  it('fails fast when a secret is missing, without printing values', () => {
    const { GOOGLE_CLIENT_SECRET: _omit, ...rest } = baseEnv;
    expect(() => loadEnv(rest)).toThrow(/GOOGLE_CLIENT_SECRET/);
  });

  it('rejects a short JWT secret', () => {
    expect(() => loadEnv({ ...baseEnv, JWT_ACCESS_SECRET: 'short' })).toThrow(/at least 32/);
  });

  it('rejects the placeholder secret in production', () => {
    expect(() => loadEnv({ ...baseEnv, NODE_ENV: 'production', JWT_ACCESS_SECRET: 'change-me-change-me-change-me-change-me' })).toThrow(/placeholder/);
  });

  it('parses CORS origins', () => {
    expect(loadEnv({ ...baseEnv, CORS_ORIGINS: 'http://a.test, http://b.test/' }).corsOrigins).toEqual(['http://a.test', 'http://b.test']);
    expect(loadEnv(baseEnv).corsOrigins).toEqual(['http://app.test']);
  });
});
