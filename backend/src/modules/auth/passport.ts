import passport from 'passport';
import { Strategy as GoogleStrategy, type Profile } from 'passport-google-oauth20';
import { config } from '../../config/index.js';
import { AuthService } from './auth.service.js';
import { logger } from '../../utils/logger.js';
import { mongoAuthEnabled, upsertGoogleUser } from './mongo-auth.js';

const authService = new AuthService();

passport.serializeUser((user: any, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id: number, done) => {
  try {
    const user = await authService.findUserById(id);
    done(null, user);
  } catch (error) {
    done(error, null);
  }
});

// Google kalitlari bo'lmasa strategiyani ro'yxatdan o'tkazmaymiz — passport
// bo'sh clientID bilan xato beradi va server umuman ishga tushmaydi.
// Mehmon rejimida (GUEST_MODE=true) Google kerak emas, shuning uchun
// kalitsiz ham server normal ishlayveradi.
const googleConfigured = Boolean(config.google.clientId && config.google.clientSecret);

if (!googleConfigured) {
  logger.warn('Google OAuth sozlanmagan — Google orqali kirish o\'chirilgan');
} else {
passport.use(
  new GoogleStrategy(
    {
      clientID: config.google.clientId,
      clientSecret: config.google.clientSecret,
      callbackURL: config.google.callbackUrl,
      passReqToCallback: true,
    },
    async (
      _req: any,
      _accessToken: string,
      _refreshToken: string,
      profile: Profile,
      done: (error: any, user?: any) => void
    ) => {
      try {
        const { id: googleId, emails, displayName, photos } = profile;
        
        if (!emails || emails.length === 0) {
          return done(new Error('No email found from Google profile'), undefined);
        }

        const email = emails[0].value;
        const name = displayName || email.split('@')[0];
        const avatar = photos && photos.length > 0 ? photos[0].value : null;

        if (mongoAuthEnabled()) {
          const user = await upsertGoogleUser({googleId,email,name,avatar});
          return done(null,user);
        }
        let user = await authService.findUserByGoogleId(googleId);

        if (!user) {
          user = await authService.createUser({
            googleId,
            email,
            name,
            avatar,
          });
          logger.info(`New user created: ${email} (${googleId})`);
        } else {
          if (user.name !== name || user.avatar !== avatar) {
            user = await authService.updateUser(user.id, { name, avatar });
            logger.info(`User updated: ${email}`);
          }
        }

        return done(null, user);
      } catch (error) {
        logger.error('Google authentication error:', error);
        return done(error, undefined);
      }
    }
  )
);
}

export { googleConfigured };
export default passport;