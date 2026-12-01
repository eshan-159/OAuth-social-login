import { Writable } from 'stream';
import pino from 'pino';
import { describe, expect, it } from 'vitest';
import { REDACT_PATHS } from '../src/logger';

describe('logger redaction', () => {
  it('redacts cookies, auth headers and tokens', () => {
    const lines: string[] = [];
    const sink = new Writable({ write(chunk, _e, cb) { lines.push(chunk.toString()); cb(); } });
    const log = pino({ redact: { paths: REDACT_PATHS, censor: '[REDACTED]' } }, sink);
    log.info({
      req: { headers: { cookie: 'refresh_token=abc', authorization: 'Bearer xyz' } },
      res: { headers: { 'set-cookie': ['access_token=t'] } },
      body: { refreshToken: 'r1', access_token: 'a1' },
    });
    const out = lines.join('');
    for (const secret of ['refresh_token=abc', 'Bearer xyz', 'access_token=t', 'r1', 'a1']) expect(out).not.toContain(secret);
    expect(out).toContain('[REDACTED]');
  });
});
