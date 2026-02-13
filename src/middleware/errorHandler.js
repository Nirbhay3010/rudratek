import { AppError } from '../utils/errors.js';
import { HTTP_STATUS } from '../config/constants.js';

/**
 * Global error handling middleware
 * Catches all errors and returns consistent JSON responses
 * Enhanced with structured logging and severity levels
 */
export function errorHandler(err, req, res, next) {
  // Default to 500 server error
  let statusCode = err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
  let message = err.message || 'Internal server error';

  // Determine log level based on status code
  const isClientError = statusCode >= 400 && statusCode < 500;
  const logLevel = isClientError ? 'warn' : 'error';

  // Structured error logging
  const logData = {
    level: logLevel,
    type: 'error',
    requestId: req.id || 'unknown',
    message: err.message,
    statusCode,
    method: req.method,
    path: req.path,
    timestamp: new Date().toISOString(),
    userAgent: req.get('user-agent')
  };

  // Only include stack trace for 5xx errors (not client errors)
  if (!isClientError) {
    logData.stack = err.stack;
  }

  // Log error with appropriate level
  if (logLevel === 'error') {
    console.error(JSON.stringify(logData));
  } else {
    console.warn(JSON.stringify(logData));
  }

  // Operational errors (AppError) - safe to send to client
  if (err.isOperational) {
    return res.status(statusCode).json({
      success: false,
      error: message,
      requestId: req.id
    });
  }

  // Programming or unknown errors - don't leak details
  return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
    success: false,
    error: 'An unexpected error occurred',
    requestId: req.id
  });
}

/**
 * 404 Not Found handler
 */
export function notFoundHandler(req, res) {
  res.status(HTTP_STATUS.NOT_FOUND).json({
    success: false,
    error: `Route ${req.method} ${req.path} not found`
  });
}
