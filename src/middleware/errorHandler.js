import { AppError } from '../utils/errors.js';
import { HTTP_STATUS } from '../config/constants.js';
import onFinished from 'on-finished';

/**
 * Global error handling middleware (FIXED VERSION)
 * FIX BUG #5: No longer leaks internal information to clients
 * FIX BUG #1: Uses on-finished to prevent memory leaks
 */
export function errorHandler(err, req, res, next) {
  // Default to 500 server error
  let statusCode = err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
  let message = err.message || 'Internal server error';

  // Determine log level based on status code
  const isClientError = statusCode >= 400 && statusCode < 500;
  const logLevel = isClientError ? 'warn' : 'error';

  // Structured error logging (always log full details internally)
  const logData = {
    level: logLevel,
    type: 'error',
    requestId: req.id || 'unknown',
    message: err.message,
    statusCode,
    method: req.method,
    path: req.path,
    timestamp: new Date().toISOString(),
    userAgent: req.get('user-agent'),
    stack: err.stack // Always log stack internally
  };

  // Add user info if available
  if (req.user) {
    logData.userId = req.user.id;
    logData.username = req.user.username;
  }

  // Log error with appropriate level
  if (logLevel === 'error') {
    console.error(JSON.stringify(logData));
  } else {
    console.warn(JSON.stringify(logData));
  }

  // FIX: Only send safe messages to client
  // Operational client errors (4xx) - safe to send message
  if (err.isOperational && isClientError) {
    return res.status(statusCode).json({
      success: false,
      error: message,
      requestId: req.id
    });
  }

  // Server errors (5xx) or non-operational errors - send generic message
  // This prevents leaking internal paths, stack traces, etc.
  if (statusCode >= 500) {
    return res.status(statusCode).json({
      success: false,
      error: 'An internal error occurred. Please try again later.',
      requestId: req.id
    });
  }

  // Non-operational 4xx errors - send generic message
  return res.status(statusCode).json({
    success: false,
    error: 'Bad request',
    requestId: req.id
  });
}

/**
 * 404 Not Found handler
 */
export function notFoundHandler(req, res) {
  res.status(HTTP_STATUS.NOT_FOUND).json({
    success: false,
    error: `Route ${req.method} ${req.path} not found`,
    requestId: req.id
  });
}

/**
 * Request logging middleware with proper cleanup
 * FIX BUG #1: Uses on-finished to prevent memory leaks
 */
export function requestLogger(req, res, next) {
  req.startTime = Date.now();

  // Log request
  console.log(JSON.stringify({
    level: 'info',
    type: 'request',
    requestId: req.id,
    method: req.method,
    path: req.path,
    query: req.query,
    timestamp: new Date().toISOString(),
    userAgent: req.get('user-agent'),
    ip: req.ip
  }));

  // Use on-finished for proper cleanup
  onFinished(res, (err, res) => {
    const duration = Date.now() - req.startTime;

    console.log(JSON.stringify({
      level: res.statusCode >= 400 ? 'warn' : 'info',
      type: 'response',
      requestId: req.id,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration,
      timestamp: new Date().toISOString()
    }));
  });

  next();
}
