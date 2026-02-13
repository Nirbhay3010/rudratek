import { PROJECT_STATUS, VALID_STATUS_TRANSITIONS, SORT_FIELDS, PROJECT_PRIORITY, HTTP_STATUS } from '../config/constants.js';
import { AppError } from '../utils/errors.js';

/**
 * Validates if a string is a valid ISO date
 * Fixed: Accept valid ISO 8601 formats, not just exact .toISOString() output
 * Accepts: "2024-02-10T00:00:00.000Z", "2024-02-10T00:00:00Z", "2024-02-10"
 */
export function isValidISODate(dateString) {
  if (!dateString || typeof dateString !== 'string') return false;

  // Try to parse the date
  const timestamp = Date.parse(dateString);

  // Check if parsing succeeded and date is valid
  if (isNaN(timestamp)) return false;

  const date = new Date(timestamp);

  // Additional check: ensure it's a reasonable date (not too far in past/future)
  // This prevents weird edge cases like Date.parse accepting "0" as a valid date
  const year = date.getFullYear();
  if (year < 1900 || year > 2100) return false;

  return true;
}

/**
 * Validates project creation data
 */
export function validateProjectCreation(data) {
  const errors = [];

  // Required fields
  // Fixed: Handle String objects and other edge cases
  if (!data.name || (typeof data.name !== 'string' && !(data.name instanceof String)) || String(data.name).trim() === '') {
    errors.push('name is required and must be a non-empty string');
  }

  if (!data.clientName || (typeof data.clientName !== 'string' && !(data.clientName instanceof String)) || String(data.clientName).trim() === '') {
    errors.push('clientName is required and must be a non-empty string');
  }

  // Status validation
  if (data.status && !Object.values(PROJECT_STATUS).includes(data.status)) {
    errors.push(`status must be one of: ${Object.values(PROJECT_STATUS).join(', ')}`);
  }

  // Date validations
  if (!data.startDate) {
    errors.push('startDate is required');
  } else if (!isValidISODate(data.startDate)) {
    errors.push('startDate must be a valid ISO 8601 date');
  }

  if (data.endDate) {
    if (!isValidISODate(data.endDate)) {
      errors.push('endDate must be a valid ISO 8601 date');
    } else if (data.startDate && isValidISODate(data.startDate)) {
      if (new Date(data.endDate) < new Date(data.startDate)) {
        errors.push('endDate cannot be before startDate');
      }
    }
  }

  // Priority validation (additional field) - now using constants
  if (data.priority && !Object.values(PROJECT_PRIORITY).includes(data.priority)) {
    errors.push(`priority must be one of: ${Object.values(PROJECT_PRIORITY).join(', ')}`);
  }

  if (errors.length > 0) {
    throw new AppError(errors.join('; '), HTTP_STATUS.BAD_REQUEST);
  }
}

/**
 * Validates status transition
 * Fixed: Validate currentStatus exists and handle edge cases properly
 */
export function validateStatusTransition(currentStatus, newStatus) {
  // Validate new status is valid
  if (!Object.values(PROJECT_STATUS).includes(newStatus)) {
    throw new AppError(
      `Invalid status. Must be one of: ${Object.values(PROJECT_STATUS).join(', ')}`,
      HTTP_STATUS.BAD_REQUEST
    );
  }

  // Validate current status is valid (defensive check)
  if (!VALID_STATUS_TRANSITIONS[currentStatus]) {
    throw new AppError(
      `Invalid current status: '${currentStatus}'`,
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }

  const allowedTransitions = VALID_STATUS_TRANSITIONS[currentStatus];

  // Check if transition is allowed
  if (!allowedTransitions.includes(newStatus)) {
    // Special message for completed status (no transitions allowed)
    if (allowedTransitions.length === 0) {
      throw new AppError(
        `Cannot transition from '${currentStatus}'. Completed projects are final.`,
        HTTP_STATUS.CONFLICT
      );
    }

    // General invalid transition message
    throw new AppError(
      `Invalid status transition from '${currentStatus}' to '${newStatus}'. Allowed transitions: ${allowedTransitions.join(', ')}`,
      HTTP_STATUS.CONFLICT
    );
  }
}

/**
 * Validates query parameters for listing projects
 * Includes pagination parameter validation
 */
export function validateListQuery(query) {
  const errors = [];

  if (query.status && !Object.values(PROJECT_STATUS).includes(query.status)) {
    errors.push(`status must be one of: ${Object.values(PROJECT_STATUS).join(', ')}`);
  }

  if (query.sort && !Object.values(SORT_FIELDS).includes(query.sort)) {
    errors.push(`sort must be one of: ${Object.values(SORT_FIELDS).join(', ')}`);
  }

  // Validate pagination parameters
  if (query.page !== undefined) {
    const page = parseInt(query.page);
    if (isNaN(page) || page < 1) {
      errors.push('page must be a positive integer');
    }
  }

  if (query.limit !== undefined) {
    const limit = parseInt(query.limit);
    if (isNaN(limit) || limit < 0 || limit > 1000) {
      errors.push('limit must be between 0 and 1000');
    }
  }

  if (errors.length > 0) {
    throw new AppError(errors.join('; '), HTTP_STATUS.BAD_REQUEST);
  }
}
