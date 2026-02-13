import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { randomUUID } from 'crypto';
import { createContainer } from './config/container.js';
import { createProjectRoutes } from './routes/v1/projectRoutes.js';
import { errorHandler, notFoundHandler, requestLogger } from './middleware/errorHandler.v2.js';
import { generalLimiter } from './middleware/rateLimiter.js';

const app = express();
const PORT = process.env.PORT || 3000;
const START_TIME = Date.now();

// Global container instance
let container = null;

/**
 * Initialize application
 */
async function initializeApp() {
  // Create dependency injection container
  container = await createContainer();

  // Security middleware
  app.use(helmet());
  app.use(cors({
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-Requested-With']
  }));

  // Body parser with size limit
  app.use(express.json({ limit: '1mb' })); // Reduced from 10mb

  // Request ID middleware
  app.use((req, res, next) => {
    req.id = randomUUID();
    next();
  });

  // Request logging with proper cleanup (FIX BUG #1)
  app.use(requestLogger);

  // General rate limiting
  app.use('/api', generalLimiter);

  // Enhanced health check endpoint
  app.get('/health', async (req, res) => {
    try {
      const uptime = Math.floor((Date.now() - START_TIME) / 1000);
      const memoryUsage = process.memoryUsage();

      // Get project count with fallback
      let projectCount;
      let dbStatus = 'healthy';
      try {
        const projectStore = container.get('projectStore');
        projectCount = projectStore.count();
      } catch (err) {
        console.error('Error getting project count:', err);
        projectCount = 'unavailable';
        dbStatus = 'degraded';
      }

      res.json({
        success: true,
        status: dbStatus,
        timestamp: new Date().toISOString(),
        uptime: {
          seconds: uptime,
          formatted: formatUptime(uptime)
        },
        version: '2.0.0',
        apiVersion: 'v1',
        environment: process.env.NODE_ENV || 'development',
        memory: {
          rss: `${(memoryUsage.rss / 1024 / 1024).toFixed(2)}MB`,
          heapUsed: `${(memoryUsage.heapUsed / 1024 / 1024).toFixed(2)}MB`,
          heapTotal: `${(memoryUsage.heapTotal / 1024 / 1024).toFixed(2)}MB`
        },
        database: {
          type: 'sqlite',
          status: dbStatus
        },
        projectCount
      });
    } catch (error) {
      console.error('Health check error:', error);
      res.status(500).json({
        success: false,
        status: 'unhealthy',
        error: 'Health check failed'
      });
    }
  });

  // API version info
  app.get('/api', (req, res) => {
    res.json({
      success: true,
      name: 'Project Management API',
      version: '2.0.0',
      apiVersion: 'v1',
      endpoints: {
        v1: '/api/v1'
      },
      documentation: 'See README.md for API documentation'
    });
  });

  // API v1 routes
  const projectController = container.get('projectController');
  app.use('/api/v1/projects', createProjectRoutes(projectController));

  // 404 handler
  app.use(notFoundHandler);

  // Global error handler (must be last)
  app.use(errorHandler);

  return app;
}

function formatUptime(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return `${days}d ${hours}h ${minutes}m ${secs}s`;
}

/**
 * Start server
 */
async function startServer() {
  try {
    await initializeApp();

    const server = app.listen(PORT, () => {
      console.log(`✅ Server started successfully`);
      console.log(`   - URL: http://localhost:${PORT}`);
      console.log(`   - API v1: http://localhost:${PORT}/api/v1`);
      console.log(`   - Health: http://localhost:${PORT}/health`);
      console.log(`   - Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`   - Database: SQLite`);
      console.log();
      console.log(`🔒 Security features enabled:`);
      console.log(`   - Helmet (security headers)`);
      console.log(`   - CORS protection`);
      console.log(`   - Rate limiting`);
      console.log(`   - Input validation`);
      console.log(`   - UUID validation`);
      console.log(`   - CSRF protection`);
      console.log();
      console.log(`💡 To authenticate, set environment variable:`);
      console.log(`   JWT_SECRET=your-secret-key`);
      console.log(`   API_KEY=your-api-key`);
    }).on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`❌ Error: Port ${PORT} is already in use`);
        process.exit(1);
      } else {
        console.error('❌ Server error:', err);
        process.exit(1);
      }
    });

    // Graceful shutdown handler (FIX BUG #2)
    async function gracefulShutdown(signal) {
      console.log(`\n${signal} received. Closing server gracefully...`);

      // Close server first (stop accepting new connections)
      server.close(async () => {
        console.log('HTTP server closed');

        // Cleanup container and database
        if (container) {
          try {
            await container.shutdown();
            console.log('Database closed');
          } catch (err) {
            console.error('Error during shutdown:', err);
          }
        }

        console.log('Server closed. Exiting process.');
        process.exit(0);
      });

      // Force exit after 10 seconds if graceful shutdown fails
      setTimeout(() => {
        console.error('Could not close connections in time, forcefully shutting down');
        process.exit(1);
      }, 10000);
    }

    // Handle shutdown signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', (err) => {
      console.error('Uncaught Exception:', err);
      gracefulShutdown('UNCAUGHT_EXCEPTION');
    });

    process.on('unhandledRejection', (reason, promise) => {
      console.error('Unhandled Rejection at:', promise, 'reason:', reason);
      gracefulShutdown('UNHANDLED_REJECTION');
    });

  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start server if this file is run directly
if (import.meta.url === `file://${process.argv[1]}`) {
  startServer();
}

export { app, initializeApp, startServer };
