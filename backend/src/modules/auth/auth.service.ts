import { userQueries, sessionQueries } from '../../database/queries.js';
import { type User, type Session, type AuthUser } from '../../types/index.js';
import { generateTokens } from './jwt.js';
import { generateRefreshToken as generateSecureRefreshToken, getExpiryDate, sanitizeUser } from '../../utils/helpers.js';
import { logger } from '../../utils/logger.js';
import { mongoAuthEnabled, mongoUserById, createMongoSession, refreshMongoSession, deleteMongoSession } from './mongo-auth.js';

export class AuthService {
  async createUser(data: {
    googleId: string;
    email: string;
    name: string;
    avatar: string | null;
  }): Promise<User> {
    const { googleId, email, name, avatar } = data;
    
    try {
      const result = userQueries.create.run(googleId, email, name, avatar);
      const userId = result.lastInsertRowid as number;
      
      const user = await this.findUserById(userId);
      if (!user) {
        throw new Error('Failed to create user');
      }
      
      return user;
    } catch (error) {
      logger.error('Error creating user:', error);
      throw new Error('Failed to create user');
    }
  }

  async findUserByGoogleId(googleId: string): Promise<User | null> {
    try {
      const user = userQueries.findByGoogleId.get(googleId) as User | undefined;
      return user || null;
    } catch (error) {
      logger.error('Error finding user by Google ID:', error);
      return null;
    }
  }

  async findUserByEmail(email: string): Promise<User | null> {
    try {
      const user = userQueries.findByEmail.get(email) as User | undefined;
      return user || null;
    } catch (error) {
      logger.error('Error finding user by email:', error);
      return null;
    }
  }

  async findUserById(id: number): Promise<User | null> {
    if (mongoAuthEnabled()) return mongoUserById(id);
    try {
      const user = userQueries.findById.get(id) as User | undefined;
      return user || null;
    } catch (error) {
      logger.error('Error finding user by ID:', error);
      return null;
    }
  }

  async updateUser(
    id: number,
    data: { name: string; avatar: string | null }
  ): Promise<User | null> {
    try {
      const { name, avatar } = data;
      userQueries.update.run(name, avatar, id);
      return await this.findUserById(id);
    } catch (error) {
      logger.error('Error updating user:', error);
      throw new Error('Failed to update user');
    }
  }

  async createSession(userId: number): Promise<{
    accessToken: string;
    refreshToken: string;
  }> {
    if (mongoAuthEnabled()) {
      const user = await mongoUserById(userId);
      if (!user) throw new Error('User not found');
      return createMongoSession(user);
    }
    try {
      const user = await this.findUserById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      // Generate JWT tokens
      const { accessToken } = generateTokens({
        userId: user.id,
        email: user.email,
        googleId: user.google_id,
      });

      // Generate secure refresh token for database storage
      const secureRefreshToken = generateSecureRefreshToken();
      // DB sessiyasi ham 365 kun — cookie bilan bir xil, shunda 1 yilgacha qayta login so'ralmaydi
      const expiresAt = getExpiryDate(365);

      // Store refresh token in database
      sessionQueries.create.run(userId, secureRefreshToken, expiresAt.toISOString());

      logger.info(`Session created for user: ${user.email}`);

      return {
        accessToken,
        refreshToken: secureRefreshToken,
      };
    } catch (error) {
      logger.error('Error creating session:', error);
      throw new Error('Failed to create session');
    }
  }

  /**
   * Refresh rotation race himoyasi:
   * Frontend bir sahifada bir nechta parallel API so'rov yuboradi. Hammasi 401
   * olganda HAR BIRI /auth/refresh ga murojaat qiladi. Birinchisi eski tokenni
   * iste'mol qilib yangisini yaratadi; qolganlari eski token bilan kelsa "not
   * found" bo'ladi → cookie o'chiriladi → foydalanuvchi tizimdan tashlanadi.
   *
   * Yechim: (1) in-flight dedupe — ayni davom etayotgan refresh ga ulanish;
   * (2) rotation cache — yaqinda rotate qilingan token uchun XUDI o'sha
   * natijani qaytarish (TTL ichida). Ikkinchi cookie bilan bir xil token
   * yozadi, hech kim 401 olmaydi.
   */
  private static refreshInFlight = new Map<
    string,
    Promise<{ accessToken: string; refreshToken: string } | null>
  >();

  private static recentRotations = new Map<
    string,
    { result: { accessToken: string; refreshToken: string }; at: number }
  >();

  private static ROTATION_CACHE_TTL_MS = 30_000;

  async refreshAccessToken(refreshToken: string): Promise<{
    accessToken: string;
    refreshToken: string;
  } | null> {
    if (mongoAuthEnabled()) return refreshMongoSession(refreshToken);
    // 1) Yaqqinda shu token rotate qilinganmi? — XUDI o'sha natijani qaytaramiz
    const cached = AuthService.recentRotations.get(refreshToken);
    if (cached) {
      if (Date.now() - cached.at < AuthService.ROTATION_CACHE_TTL_MS) {
        return cached.result;
      }
      AuthService.recentRotations.delete(refreshToken);
    }

    // 2) Ayni davom etayotgan refresh bor-mi? — uning natijasiga ulanamiz
    const existing = AuthService.refreshInFlight.get(refreshToken);
    if (existing) return existing;

    // Keshda eskirgan yozuvlarni vaqti-vaqti bilan tozalaymiz
    if (AuthService.recentRotations.size > 100) {
      const now = Date.now();
      for (const [key, value] of AuthService.recentRotations) {
        if (now - value.at >= AuthService.ROTATION_CACHE_TTL_MS) {
          AuthService.recentRotations.delete(key);
        }
      }
    }

    const promise = this.doRefreshAccessToken(refreshToken)
      .then((result) => {
        if (result) {
          AuthService.recentRotations.set(refreshToken, {
            result,
            at: Date.now(),
          });
        }
        return result;
      })
      .finally(() => {
        AuthService.refreshInFlight.delete(refreshToken);
      });
    AuthService.refreshInFlight.set(refreshToken, promise);
    return promise;
  }

  private async doRefreshAccessToken(refreshToken: string): Promise<{
    accessToken: string;
    refreshToken: string;
  } | null> {
    try {
      // Find session by refresh token
      const session = sessionQueries.findByRefreshToken.get(refreshToken) as Session | undefined;
      
      if (!session) {
        // Token bazadan topilmadi — ehtimol parallel so'rov uni allaqachon
        // almashtirib bo'lgan. Qisqa kutib qayta tekshiramiz (race uchun himoya).
        await new Promise((resolve) => setTimeout(resolve, 150));
        const retrySession = sessionQueries.findByRefreshToken.get(refreshToken) as Session | undefined;
        if (!retrySession) {
          logger.warn('Refresh token not found in database');
          return null;
        }
        return this.consumeSessionForRefresh(retrySession, refreshToken);
      }

      return this.consumeSessionForRefresh(session, refreshToken);
    } catch (error) {
      logger.error('Error refreshing token:', error);
      return null;
    }
  }

  /** Session mavjud va yaroqli — tokenlarni almashtirish */
  private async consumeSessionForRefresh(
    session: Session,
    refreshToken: string,
  ): Promise<{ accessToken: string; refreshToken: string } | null> {
    // Check if session is expired
    if (new Date(session.expires_at) < new Date()) {
      logger.warn('Session expired');
      await this.deleteSession(refreshToken);
      return null;
    }

    // Get user
    const user = await this.findUserById(session.user_id);
    if (!user) {
      logger.warn('User not found for refresh token');
      await this.deleteSession(refreshToken);
      return null;
    }

    // Atomically consume: faqat birinchi o'chiruvchi davom etadi,
    // qolgan parallel chaqiruvlar rotation cache yoki in-flight orqali
    // xuddi shu natijani oladi.
    const deleted = sessionQueries.delete.run(refreshToken);
    if ((deleted as unknown as { changes: number }).changes === 0) {
      // Boshqa so'rov tokenni allaqachon iste'mol qilgan — uning natijasiga ulanamiz
      const inFlight = AuthService.refreshInFlight.get(refreshToken);
      if (inFlight) return inFlight;
      await new Promise((resolve) => setTimeout(resolve, 150));
      const cached = AuthService.recentRotations.get(refreshToken);
      if (cached && Date.now() - cached.at < AuthService.ROTATION_CACHE_TTL_MS) {
        return cached.result;
      }
      const retrySession = sessionQueries.findByRefreshToken.get(refreshToken) as Session | undefined;
      if (retrySession) return this.consumeSessionForRefresh(retrySession, refreshToken);
      return null;
    }

    // Create new session with new tokens
    return this.createSession(user.id);
  }

  /**
   * Bazasiz (serverless) mehmon sessiyasi.
   * SQLite mavjud bo'lmaganda foydalanuvchini saqlash imkonsiz, lekin token kerak:
   * JWT stateless bo'lgani uchun uni to'g'ridan-to'g'ri beramiz.
   * Refresh token bazaga yozilmaydi — token muddati tugasa frontend qayta guest login qiladi.
   */
  createStatelessGuestSession(): { accessToken: string; refreshToken: string } {
    const { accessToken } = generateTokens({
      userId: 1,
      email: 'guest@nurauto.local',
      googleId: 'guest-user',
    });
    return { accessToken, refreshToken: generateSecureRefreshToken() };
  }

  async deleteSession(refreshToken: string): Promise<void> {
    if (mongoAuthEnabled()) return deleteMongoSession(refreshToken);
    try {
      sessionQueries.delete.run(refreshToken);
      logger.info(`Session deleted for token: ${refreshToken.substring(0, 20)}...`);
    } catch (error) {
      logger.error('Error deleting session:', error);
      throw new Error('Failed to delete session');
    }
  }

  async deleteAllSessions(userId: number): Promise<void> {
    try {
      sessionQueries.deleteByUserId.run(userId);
      logger.info(`All sessions deleted for user ID: ${userId}`);
    } catch (error) {
      logger.error('Error deleting user sessions:', error);
      throw new Error('Failed to delete user sessions');
    }
  }

  async cleanupExpiredSessions(): Promise<void> {
    try {
      const result = sessionQueries.deleteExpired.run();
      const changes = result.changes || 0;
      if (changes > 0) {
        logger.info(`Cleaned up ${changes} expired sessions`);
      }
    } catch (error) {
      logger.error('Error cleaning up expired sessions:', error);
    }
  }

  async getUserFromSession(refreshToken: string): Promise<AuthUser | null> {
    try {
      const session = sessionQueries.findByRefreshToken.get(refreshToken) as Session | undefined;
      
      if (!session) {
        return null;
      }

      if (new Date(session.expires_at) < new Date()) {
        await this.deleteSession(refreshToken);
        return null;
      }

      const user = await this.findUserById(session.user_id);
      if (!user) {
        return null;
      }

      return sanitizeUser(user);
    } catch (error) {
      logger.error('Error getting user from session:', error);
      return null;
    }
  }
}