import { OAuth2 } from 'oauth';
import crypto from 'crypto';
import { config } from '../../config/index.js';

// YouTube OAuth scopes
export const YOUTUBE_SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
].join(' ');

export class YouTubeOAuth {
  private oauth2: OAuth2;
  private redirectUri: string;

  constructor() {
    this.redirectUri = process.env.YOUTUBE_REDIRECT_URI || 'http://localhost:4502/youtube/callback';
    
    this.oauth2 = new OAuth2(
      config.google.clientId,
      config.google.clientSecret,
      'https://accounts.google.com',
      '/o/oauth2/auth',
      '/o/oauth2/token'
    );
  }

  /**
   * @param forceConsent true — rozilik ekrani majburan ko'rsatiladi (birinchi
   * ulash yoki token bekor qilingan holatda — yangi refresh_token kafolati uchun).
   * false — agar foydalanuvchi avval rozi bo'lgan bo'lsa, Google jim o'tadi.
   * Har doim 'consent' bersak, foydalanuvchi HAR safar qayta ulashdan zerigadi.
   */
  getAuthorizationUrl(state: string, forceConsent = true): string {
    return this.oauth2.getAuthorizeUrl({
      redirect_uri: this.redirectUri,
      scope: YOUTUBE_SCOPES,
      state: state,
      access_type: 'offline',
      ...(forceConsent ? { prompt: 'consent' as const } : {}),
      response_type: 'code',
    });
  }

  async getTokens(code: string): Promise<{
    access_token: string;
    refresh_token: string;
    expires_in: number;
    token_type: string;
    scope: string;
  }> {
    return new Promise((resolve, reject) => {
      this.oauth2.getOAuthAccessToken(
        code,
        {
          redirect_uri: this.redirectUri,
          grant_type: 'authorization_code',
        },
        (error, accessToken, refreshToken, params) => {
          if (error) {
            reject(error);
            return;
          }

          resolve({
            access_token: accessToken || '',
            refresh_token: refreshToken || '',
            expires_in: parseInt(params?.expires_in || '3600', 10),
            token_type: params?.token_type || 'Bearer',
            scope: params?.scope || '',
          });
        }
      );
    });
  }

  async refreshAccessToken(refreshToken: string): Promise<{
    access_token: string;
    expires_in: number;
    token_type: string;
    scope: string;
  }> {
    return new Promise((resolve, reject) => {
      this.oauth2.getOAuthAccessToken(
        refreshToken,
        {
          grant_type: 'refresh_token',
        },
        (error, accessToken, _newRefreshToken, params) => {
          if (error) {
            reject(error);
            return;
          }

          resolve({
            access_token: accessToken || '',
            expires_in: parseInt(params?.expires_in || '3600', 10),
            token_type: params?.token_type || 'Bearer',
            scope: params?.scope || '',
          });
        }
      );
    });
  }

  generateState(userId: number): string {
    const data = JSON.stringify({ userId, timestamp: Date.now() });
    const buffer = Buffer.from(data);
    const encoded = buffer.toString('base64');
    const secret = process.env.OAUTH_STATE_SECRET || 'default_oauth_secret_key';
    const hash = crypto.createHmac('sha256', secret).update(encoded).digest('hex');
    return `${encoded}.${hash}`;
  }

  verifyState(state: string): { userId: number } | null {
    try {
      const parts = state.split('.');
      if (parts.length !== 2) {
        return null;
      }

      const [encoded, hash] = parts;
      const secret = process.env.OAUTH_STATE_SECRET || 'default_oauth_secret_key';
      const computedHash = crypto.createHmac('sha256', secret).update(encoded).digest('hex');

      if (hash !== computedHash) {
        return null;
      }

      const decoded = Buffer.from(encoded, 'base64').toString('utf-8');
      const data = JSON.parse(decoded);
      
      if (!data.userId || !data.timestamp) {
        return null;
      }

      // Check if state is not older than 10 minutes
      const age = Date.now() - data.timestamp;
      if (age > 10 * 60 * 1000) {
        return null;
      }

      return { userId: data.userId };
    } catch (error) {
      return null;
    }
  }
}

/** Umumiy instance — service va app.ts tomonidan ishlatiladi */
export const youtubeOAuth = new YouTubeOAuth();