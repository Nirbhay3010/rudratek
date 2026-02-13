import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { randomUUID } from 'crypto';
import rateLimit from 'express-rate-limit';
import { createContainer } from './config/container.js';
import { createProjectRoutes } from './routes/v1/projectRoutes.js';
import { createAuthRoutes } from './routes/v1/authRoutes.js';
import { errorHandler, notFoundHandler, requestLogger } from './middleware/errorHandler.js';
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

  // Enhanced security middleware
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
      },
    },
    hsts: {
      maxAge: 31536000, // 1 year
      includeSubDomains: true,
      preload: true
    }
  }));

  // FIX: Tighten CORS - validate origin properly
  const allowedOrigins = process.env.CORS_ORIGIN ?
    process.env.CORS_ORIGIN.split(',').map(o => o.trim()) :
    ['http://localhost:3000', 'http://localhost:3001'];

  app.use(cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, Postman, curl)
      if (!origin) return callback(null, true);

      if (process.env.NODE_ENV === 'production' && !allowedOrigins.includes(origin)) {
        return callback(new Error('CORS policy violation'), false);
      }

      callback(null, true);
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-Requested-With'],
    credentials: true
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

  // FIX: Add rate limiting to health endpoint (prevent DoS)
  const healthLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 30, // 30 requests per minute
    message: { success: false, error: 'Too many health check requests' },
    standardHeaders: true
  });

  // Enhanced health check endpoint with proper error codes
  // FIX: Return 500 when degraded, not 200
  app.get('/health', healthLimiter, async (req, res) => {
    try {
      const uptime = Math.floor((Date.now() - START_TIME) / 1000);
      const memoryUsage = process.memoryUsage();

      // Get project count with proper error handling
      let projectCount;
      let dbStatus = 'healthy';
      let httpStatus = 200;

      try {
        const projectStore = container.get('projectStore');
        projectCount = projectStore.count();

        // Verify database is actually responsive
        const testQuery = projectStore.findAll({ limit: 1 });
        if (!Array.isArray(testQuery)) {
          throw new Error('Database query returned invalid result');
        }
      } catch (err) {
        console.error('Database health check failed:', err);
        projectCount = 'unavailable';
        dbStatus = 'degraded';
        httpStatus = 503; // Service Unavailable
      }

      res.status(httpStatus).json({
        success: httpStatus === 200,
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
          heapTotal: `${(memoryUsage.heapTotal / 1024 / 1024).toFixed(2)}MB`,
          external: `${(memoryUsage.external / 1024 / 1024).toFixed(2)}MB`
        },
        database: {
          type: 'sqlite',
          status: dbStatus
        },
        projectCount
      });
    } catch (error) {
      console.error('Health check critical error:', error);
      res.status(500).json({
        success: false,
        status: 'unhealthy',
        error: 'Health check failed',
        timestamp: new Date().toISOString()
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
      documentation: 'See README.md for API documentation',
      security: {
        authentication: 'JWT + API Keys',
        rateLimiting: 'Enabled',
        csrf: 'Required for mutations'
      }
    });
  });

  // API v1 routes
  const db = container.get('db');
  app.use('/api/v1/auth', createAuthRoutes(db));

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
      console.log(`   - Helmet (enhanced CSP, HSTS)`);
      console.log(`   - CORS protection (strict origins)`);
      console.log(`   - Rate limiting (all endpoints)`);
      console.log(`   - Input validation & XSS prevention (enhanced)`);
      console.log(`   - UUID validation`);
      console.log(`   - CSRF protection (fixed bypass)`);
      console.log(`   - SQL injection prevention`);
      console.log();
      console.log(`💡 To authenticate, set environment variables:`);
      console.log(`   JWT_SECRET=your-secret-key (REQUIRED in production)`);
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
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
if (process.argv[1] === __filename) {
  startServer();
}

export { app, initializeApp, startServer };
