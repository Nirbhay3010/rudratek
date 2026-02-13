import { validate as uuidValidate } from 'uuid';
import { AppError } from '../utils/errors.js';
import { HTTP_STATUS } from '../config/constants.js';

/**
 * Validate UUID format in route parameters
 * FIX BUG #4: Prevents invalid UUIDs from reaching service layer
 */
export function validateUUID(paramName = 'id') {
  return (req, res, next) => {
    const value = req.params[paramName];

    if (!value) {
      return next(new AppError(`Missing parameter: ${paramName}`, HTTP_STATUS.BAD_REQUEST));
    }

    if (!uuidValidate(value)) {
      return next(new AppError('Invalid project ID format', HTTP_STATUS.BAD_REQUEST));
    }

    next();
  };
}

/**
 * Validate request body size and structure
 * FIX BUG #7: Prevents oversized payloads
 */
export function validateRequestBody(req, res, next) {
  if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT') {
    // Check if body exists
    if (!req.body || typeof req.body !== 'object') {
      return next(new AppError('Request body must be a valid JSON object', HTTP_STATUS.BAD_REQUEST));
    }

    // Check for excessively large string fields
    const MAX_STRING_LENGTH = 10000;

    for (const [key, value] of Object.entries(req.body)) {
      if (typeof value === 'string' && value.length > MAX_STRING_LENGTH) {
        return next(new AppError(
          `Field '${key}' exceeds maximum length of ${MAX_STRING_LENGTH} characters`,
          HTTP_STATUS.BAD_REQUEST
        ));
      }
    }
  }

  next();
}

/**
 * Sanitize string inputs to prevent XSS
 * FIX SEC #3: Basic XSS prevention
 */
export function sanitizeInputs(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    for (const [key, value] of Object.entries(req.body)) {
      if (typeof value === 'string') {
        // Remove any HTML tags and dangerous characters
        req.body[key] = value
          .replace(/<[^>]*>/g, '') // Remove HTML tags
          .replace(/[<>\"']/g, '')  // Remove dangerous chars
          .trim();
      }
    }
  }

  next();
}

/**
 * Require specific content type
 */
export function requireJSON(req, res, next) {
  if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT') {
    const contentType = req.get('Content-Type');

    if (!contentType || !contentType.includes('application/json')) {
      return next(new AppError(
        'Content-Type must be application/json',
        HTTP_STATUS.BAD_REQUEST
      ));
    }
  }

  next();
}

/**
 * Prevent CSRF attacks by requiring custom header
 * FIX SEC #2: CSRF protection for state-changing operations
 */
export function requireCustomHeader(req, res, next) {
  // Only check for state-changing operations
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }

  // Skip for API key authentication
  if (req.get('X-API-Key')) {
    return next();
  }

  // Require X-Requested-With header (prevents simple CSRF)
  const customHeader = req.get('X-Requested-With');

  if (!customHeader || customHeader !== 'XMLHttpRequest') {
    return next(new AppError(
      'Missing required header: X-Requested-With',
      HTTP_STATUS.FORBIDDEN
    ));
  }

  next();
}
