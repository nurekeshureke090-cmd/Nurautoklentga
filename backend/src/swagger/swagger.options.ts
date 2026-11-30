import swaggerJsdoc from 'swagger-jsdoc';
import path from 'path';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'NurAuto API',
      version: '1.0.0',
      description: 'NurAuto - AI-powered YouTube Video Studio API',
      contact: {
        name: 'NurAuto Team',
        email: 'team@nurauto.com',
      },
    },
    servers: [
      { url: 'https://pyksel.com.uz', description: 'Production server' },
      { url: 'http://localhost:4502', description: 'Development server' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    security: [{ bearerAuth: [] }],
    tags: [
      { name: 'Auth', description: 'Authentication endpoints' },
      { name: 'YouTube', description: 'YouTube integration endpoints' },
      { name: 'Research', description: 'Market research endpoints' },
      { name: 'AI', description: 'AI analysis endpoints' },
      { name: 'Video Ideas', description: 'Video idea generation endpoints' },
      { name: 'Script', description: 'Script generation endpoints' },
      { name: 'Thumbnail', description: 'Thumbnail generation endpoints' },
      { name: 'Image', description: 'Image generation endpoints' },
      { name: 'Audio', description: 'Text-to-speech audio generation (Edge TTS)' },
      { name: 'Video', description: 'Video generation (FFmpeg)' },
      { name: 'Support', description: 'Support endpoints' },
      { name: 'Health', description: 'Health check endpoints' },
    ],
  },
  apis: [
    path.join(process.cwd(), 'src/modules/**/*.routes.ts'),
    path.join(process.cwd(), 'dist/modules/**/*.routes.js'),
  ],
};

export default options;
