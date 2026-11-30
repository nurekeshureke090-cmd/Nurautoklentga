import { type Server } from 'http';
import { createApp } from './app.js';
import { config } from './config/index.js';
import { getDatabase, closeDatabase } from './database/index.js';
import { logger } from './utils/logger.js';
import { AuthService } from './modules/auth/auth.service.js';

const authService: AuthService = new AuthService();

async function startServer(): Promise<void> {
  try {
    getDatabase();
    logger.info('Database initialized successfully');

    await authService.cleanupExpiredSessions();
    logger.info('Expired sessions cleaned up successfully');

    const app = createApp();

    const server: Server = app.listen(config.port, () => {
      logger.info(`🚀 NurAuto Auth Server is running on port ${config.port}`);
      logger.info(`📝 Environment: ${process.env.NODE_ENV || 'development'}`);
      logger.info(`🔗 Frontend URL: ${config.frontendUrl}`);
      logger.info(`🔐 Google OAuth Callback: ${config.google.callbackUrl}`);
      logger.info(`📊 Health check: http://localhost:${config.port}/health`);
    });

    const gracefulShutdown = (signal: string): void => {
      logger.info(`Received ${signal}, shutting down gracefully...`);
      
      server.close(() => {
        logger.info('HTTP server closed');
        closeDatabase();
        logger.info('Shutdown complete');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    process.on('uncaughtException', (error: Error) => {
      logger.error('Uncaught exception:', {
        error: error.message,
        stack: error.stack,
      });
      process.exit(1);
    });

    process.on('unhandledRejection', (reason: unknown) => {
      logger.error('Unhandled rejection:', reason);
      process.exit(1);
    });

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();