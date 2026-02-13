import { validate as uuidValidate } from 'uuid';
import validator from 'validator';
import { filterXSS } from 'xss';
import { AppError } from '../utils/errors.js';
import { HTTP_STATUS } from '../config/constants.js';

/**
 * Enhanced validation middleware with proper XSS prevention
 * FIXES: High-priority XSS and CSRF issues
 */

// Configuration constants for better code quality
const MAX_STRING_LENGTH = 10000; // Overall max
const MAX_NAME_LENGTH = 255; // Reasonable max for business names
const MAX_SEARCH_LENGTH = 100; // Search term limit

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
 * ENHANCED: Now includes reasonable field length limits
 */
export function validateRequestBody(req, res, next) {
  if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT') {
    // Check if body exists
    if (!req.body || typeof req.body !== 'object') {
      return next(new AppError('Request body must be a valid JSON object', HTTP_STATUS.BAD_REQUEST));
    }

    // Check for excessively large string fields
    for (const [key, value] of Object.entries(req.body)) {
      if (typeof value === 'string') {
        // Overall safety limit
        if (value.length > MAX_STRING_LENGTH) {
          return next(new AppError(
            `Field '${key}' exceeds maximum length of ${MAX_STRING_LENGTH} characters`,
            HTTP_STATUS.BAD_REQUEST
          ));
        }

        // Specific field limits for better code quality
        if ((key === 'name' || key === 'clientName') && value.length > MAX_NAME_LENGTH) {
          return next(new AppError(
            `Field '${key}' must be ${MAX_NAME_LENGTH} characters or less`,
            HTTP_STATUS.BAD_REQUEST
          ));
        }

        if (key === 'search' && value.length > MAX_SEARCH_LENGTH) {
          return next(new AppError(
            `Search term must be ${MAX_SEARCH_LENGTH} characters or less`,
            HTTP_STATUS.BAD_REQUEST
          ));
        }
      }
    }
  }

  next();
}

/**
 * Sanitize string inputs to prevent XSS
 * CRITICAL FIX: Proper XSS prevention using industry-standard library
 *
 * This replaces the previous simplistic approach with comprehensive protection:
 * - Handles encoded attacks (e.g., &lt;script&gt;)
 * - Prevents JavaScript URLs
 * - Removes event handlers
 * - Preserves legitimate data (e.g., O'Brien Corp)
 */
export function sanitizeInputs(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    for (const [key, value] of Object.entries(req.body)) {
      if (typeof value === 'string') {
        // Use xss library for comprehensive sanitization
        const sanitized = filterXSS(value, {
          whiteList: {}, // No HTML tags allowed
          stripIgnoreTag: true, // Remove all tags
          stripIgnoreTagBody: ['script', 'style'] // Remove content of dangerous tags
        });

        // Also normalize Unicode to prevent bypass attacks
        req.body[key] = sanitized.normalize('NFC').trim();

        // Additional validation: prevent JavaScript URLs
        if (validator.isURL(sanitized, { protocols: ['javascript'], require_protocol: true })) {
          return next(new AppError(
            `Invalid content in field '${key}'`,
            HTTP_STATUS.BAD_REQUEST
          ));
        }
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
 * CRITICAL FIX: API keys no longer bypass CSRF protection in browser contexts
 *
 * Security model:
 * - Browser requests MUST include X-Requested-With header
 * - Server-to-server requests with API keys are allowed (can't be CSRF'd)
 * - But API keys in browsers still require CSRF header
 */
export function requireCustomHeader(req, res, next) {
  // Only check for state-changing operations
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }

  const customHeader = req.get('X-Requested-With');
  const apiKey = req.get('X-API-Key');
  const authHeader = req.get('Authorization');

  // If custom header is present and correct, allow
  if (customHeader === 'XMLHttpRequest') {
    return next();
  }

  // CRITICAL FIX: API keys don't bypass CSRF for browser requests
  // Only allow CSRF bypass for legitimate server-to-server requests
  // Check if this looks like a server-to-server request:
  // - Has API key AND no browser-like User-Agent
  const userAgent = req.get('User-Agent') || '';
  const isBrowserLike = /Mozilla|Chrome|Safari|Firefox|Edge|Opera/i.test(userAgent);

  if (apiKey && !isBrowserLike) {
    // Legitimate server-to-server request, allow without CSRF header
    return next();
  }

  // All other cases require the CSRF header
  if (!customHeader) {
    return next(new AppError(
      'Missing required header: X-Requested-With (CSRF protection)',
      HTTP_STATUS.FORBIDDEN
    ));
  }

  return next(new AppError(
    'Invalid value for X-Requested-With header',
    HTTP_STATUS.FORBIDDEN
  ));
}

/**
 * Validate search query parameters
 * Ensures search terms are safe and reasonable
 */
export function validateSearchQuery(req, res, next) {
  if (req.query.search) {
    const search = String(req.query.search);

    // Length check
    if (search.length > MAX_SEARCH_LENGTH) {
      return next(new AppError(
        `Search term must be ${MAX_SEARCH_LENGTH} characters or less`,
        HTTP_STATUS.BAD_REQUEST
      ));
    }

    // Sanitize search term
    req.query.search = filterXSS(search, { whiteList: {} })
      .normalize('NFC')
      .trim();
  }

  next();
}

/**
 * Validate pagination parameters
 * FIXES: Integer overflow protection
 */
export function validatePagination(req, res, next) {
  const MAX_SAFE_PAGE = 1000000; // Prevent overflow
  const MAX_LIMIT = 1000;

  if (req.query.page !== undefined) {
    const page = parseInt(req.query.page, 10);
    if (isNaN(page) || page < 1 || page > MAX_SAFE_PAGE) {
      return next(new AppError(
        `Page must be between 1 and ${MAX_SAFE_PAGE}`,
        HTTP_STATUS.BAD_REQUEST
      ));
    }
  }

  if (req.query.limit !== undefined) {
    const limit = parseInt(req.query.limit, 10);
    if (isNaN(limit) || limit < 0 || limit > MAX_LIMIT) {
      return next(new AppError(
        `Limit must be between 0 and ${MAX_LIMIT}`,
        HTTP_STATUS.BAD_REQUEST
      ));
    }
  }

  next();
}
