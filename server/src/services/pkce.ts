import crypto from 'crypto';

export function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** RFC 7636 code_verifier: 43 chars of base64url from 32 random bytes. */
export function generateCodeVerifier(): string {
  return base64Url(crypto.randomBytes(32));
}

/** RFC 7636 S256: BASE64URL(SHA256(ASCII(code_verifier))). */
export function codeChallengeS256(verifier: string): string {
  return base64Url(crypto.createHash('sha256').update(verifier, 'ascii').digest());
}

export function generateState(): string {
  return base64Url(crypto.randomBytes(32));
}

export function randomToken(bytes = 32): string {
  return base64Url(crypto.randomBytes(bytes));
}

/** Constant-time string comparison (false for different lengths). */
export function timingSafeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}
