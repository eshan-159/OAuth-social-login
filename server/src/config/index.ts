import dotenv from 'dotenv';

dotenv.config();

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optionalEnv(key: string, fallback: string): string {
  return process.env[key] || fallback;
}

export const config = {
  env: optionalEnv('NODE_ENV', 'development'),
  port: parseInt(optionalEnv('PORT', '4000'), 10),
  serverUrl: optionalEnv('SERVER_URL', 'http://localhost:4000'),
  clientUrl: optionalEnv('CLIENT_URL', 'http://localhost:3000'),

  database: {
    url: requireEnv('DATABASE_URL'),
  },

  jwt: {
    accessSecret: requireEnv('JWT_ACCESS_SECRET'),
    refreshSecret: requireEnv('JWT_REFRESH_SECRET'),
    accessExpiry: optionalEnv('JWT_ACCESS_EXPIRY', '15m'),
    refreshExpiry: optionalEnv('JWT_REFRESH_EXPIRY', '7d'),
  },

  oauth: {
    google: {
      clientId: optionalEnv('GOOGLE_CLIENT_ID', ''),
      clientSecret: optionalEnv('GOOGLE_CLIENT_SECRET', ''),
      redirectUri: '',
    },
    github: {
      clientId: optionalEnv('GITHUB_CLIENT_ID', ''),
      clientSecret: optionalEnv('GITHUB_CLIENT_SECRET', ''),
      redirectUri: '',
    },
    facebook: {
      clientId: optionalEnv('FACEBOOK_CLIENT_ID', ''),
      clientSecret: optionalEnv('FACEBOOK_CLIENT_SECRET', ''),
      redirectUri: '',
    },
    apple: {
      clientId: optionalEnv('APPLE_CLIENT_ID', ''),
      teamId: optionalEnv('APPLE_TEAM_ID', ''),
      keyId: optionalEnv('APPLE_KEY_ID', ''),
      privateKey: optionalEnv('APPLE_PRIVATE_KEY', ''),
      redirectUri: '',
    },
    microsoft: {
      clientId: optionalEnv('MICROSOFT_CLIENT_ID', ''),
      clientSecret: optionalEnv('MICROSOFT_CLIENT_SECRET', ''),
      tenantId: optionalEnv('MICROSOFT_TENANT_ID', 'common'),
      redirectUri: '',
    },
  },

  cookies: {
    secure: optionalEnv('NODE_ENV', 'development') === 'production',
    sameSite: 'lax' as const,
    httpOnly: true,
    domain: optionalEnv('COOKIE_DOMAIN', ''),
  },
};

// Compute redirect URIs
config.oauth.google.redirectUri = `${config.serverUrl}/auth/google/callback`;
config.oauth.github.redirectUri = `${config.serverUrl}/auth/github/callback`;
config.oauth.facebook.redirectUri = `${config.serverUrl}/auth/facebook/callback`;
config.oauth.apple.redirectUri = `${config.serverUrl}/auth/apple/callback`;
config.oauth.microsoft.redirectUri = `${config.serverUrl}/auth/microsoft/callback`;
