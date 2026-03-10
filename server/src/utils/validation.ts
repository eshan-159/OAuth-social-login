import { config } from '../config';

const ALLOWED_ORIGINS = [config.clientUrl];

export function isValidRedirectUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return ALLOWED_ORIGINS.some(origin => {
      const allowedUrl = new URL(origin);
      return parsed.origin === allowedUrl.origin;
    });
  } catch {
    return false;
  }
}
