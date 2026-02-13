import jwt from 'jsonwebtoken';
import { AppError } from '../utils/errors.js';
import { HTTP_STATUS } from '../config/constants.js';

// CRITICAL FIX: Enforce JWT_SECRET in production
const JWT_SECRET = process.env.JWT_SECRET || (() => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: JWT_SECRET environment variable must be set in production!');
  }
  console.warn('⚠️  WARNING: Using default JWT_SECRET. Set JWT_SECRET environment variable!');
  return 'dev-secret-key-change-in-production-32chars-minimum';
})();

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';

/**
 * Authentication middleware - verifies JWT token
 */
export function authenticate(req, res, next) {
  try {
    const authHeader = req.get('Authorization');

    if (!authHeader) {
      throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
    }

    const token = authHeader.replace('Bearer ', '');

    if (!token) {
      throw new AppError('Invalid authorization header', HTTP_STATUS.UNAUTHORIZED);
    }

    // Verify JWT
    const decoded = jwt.verify(token, JWT_SECRET);

    // Attach user to request
    req.user = {
      id: decoded.id,
      username: decoded.username,
      role: decoded.role,
      permissions: decoded.permissions || []
    };

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return next(new AppError('Invalid token', HTTP_STATUS.UNAUTHORIZED));
    }
    if (error.name === 'TokenExpiredError') {
      return next(new AppError('Token expired', HTTP_STATUS.UNAUTHORIZED));
    }
    next(error);
  }
}

/**
 * Authorization middleware - checks if user has required permission
 */
export function authorize(...requiredPermissions) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED));
    }

    // Admin has all permissions
    if (req.user.role === 'admin') {
      return next();
    }

    // Check if user has at least one of the required permissions
    const hasPermission = requiredPermissions.some(permission =>
      req.user.permissions.includes(permission)
    );

    if (!hasPermission) {
      return next(new AppError('Insufficient permissions', HTTP_STATUS.FORBIDDEN));
    }

    next();
  };
}

/**
 * Optional authentication - doesn't fail if no token
 * Useful for public endpoints that have different behavior for authenticated users
 */
export function optionalAuthenticate(req, res, next) {
  try {
    const authHeader = req.get('Authorization');

    if (!authHeader) {
      return next(); // No token, continue without user
    }

    const token = authHeader.replace('Bearer ', '');
    const decoded = jwt.verify(token, JWT_SECRET);

    req.user = {
      id: decoded.id,
      username: decoded.username,
      role: decoded.role,
      permissions: decoded.permissions || []
    };

    next();
  } catch (error) {
    // Invalid token, continue without user
    next();
  }
}

/**
 * Generate JWT token for user
 */
export function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role,
      permissions: user.permissions || []
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

/**
 * API Key authentication (for service-to-service)
 */
export function authenticateApiKey(req, res, next) {
  const apiKey = req.get('X-API-Key');

  if (!apiKey) {
    return next(new AppError('API key required', HTTP_STATUS.UNAUTHORIZED));
  }

  // Validate API key against database
  // For now, just check environment variable
  const validApiKey = process.env.API_KEY;

  if (!validApiKey || apiKey !== validApiKey) {
    return next(new AppError('Invalid API key', HTTP_STATUS.UNAUTHORIZED));
  }

  // Set service user
  req.user = {
    id: 'service',
    username: 'api-service',
    role: 'admin',
    permissions: ['*']
  };

  next();
}

/**
 * Either JWT or API key authentication
 */
export function authenticateEither(req, res, next) {
  const authHeader = req.get('Authorization');
  const apiKey = req.get('X-API-Key');

  if (apiKey) {
    return authenticateApiKey(req, res, next);
  }

  if (authHeader) {
    return authenticate(req, res, next);
  }

  return next(new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED));
}
