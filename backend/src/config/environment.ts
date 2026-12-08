import dotenv from 'dotenv';

dotenv.config();

/**
 * Vercel'da FRONTEND_URL qo'yilmagan bo'lsa ham asosiy domenni topamiz
 * (Vercel VERCEL_PROJECT_PRODUCTION_URL ni o'zi beradi).
 */
const frontendUrl = (
  process.env.FRONTEND_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
  'http://localhost:5173'
).trim().replace(/\/$/, '');

/**
 * Google login qaytish manzili. Vercel'da backend `/backend/*` ostida turadi,
 * shuning uchun GOOGLE_CALLBACK_URL qo'yilmasa localhost emas, sayt domeni olinadi.
 */
const googleCallbackUrl =
  process.env.GOOGLE_CALLBACK_URL ||
  (process.env.VERCEL ? `${frontendUrl}/backend/auth/google/callback` : 'http://localhost:4502/auth/google/callback');

export const config = {
  port: parseInt(process.env.PORT || '4502', 10),
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    callbackUrl: googleCallbackUrl,
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'default_jwt_secret',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'default_jwt_refresh_secret',
    accessTokenExpiry: '15m',
    refreshTokenExpiry: '30d',
  },
  frontendUrl,
  isDevelopment: process.env.NODE_ENV !== 'production',
};

// Validate required environment variables
const requiredEnvVars = [
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
];

for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    console.warn(`Warning: ${envVar} is not set in environment variables`);
  }
}