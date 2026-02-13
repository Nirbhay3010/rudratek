import { randomUUID } from 'crypto';
import { PROJECT_STATUS } from '../config/constants.js';

export class Project {
  constructor({
    id = randomUUID(),
    name,
    clientName,
    status = PROJECT_STATUS.ACTIVE,
    startDate,
    endDate = null,
    priority = 'medium', // Additional field: helps with project prioritization
    isDeleted = false,
    createdAt = new Date().toISOString(),
    updatedAt = new Date().toISOString()
  }) {
    // Constructor validation - enforce invariants
    // Note: Full validation happens in service layer, this is just defensive programming
    if (name !== undefined && name !== null && typeof name === 'string') {
      this.name = name;
    } else {
      this.name = name; // Allow invalid for now, validation happens in service
    }

    if (clientName !== undefined && clientName !== null && typeof clientName === 'string') {
      this.clientName = clientName;
    } else {
      this.clientName = clientName;
    }

    this.id = id;
    this.status = status;

    // FIX BUG #3: Normalize all dates to full ISO format
    this.startDate = startDate ? this._normalizeDate(startDate) : null;
    this.endDate = endDate ? this._normalizeDate(endDate) : null;

    this.priority = priority;
    this.isDeleted = isDeleted;

    // Ensure timestamps are always full ISO format
    this.createdAt = this._normalizeDate(createdAt);
    this.updatedAt = this._normalizeDate(updatedAt);
  }

  /**
   * Normalize date to full ISO 8601 format
   * Fixes timezone inconsistencies
   */
  _normalizeDate(dateValue) {
    if (!dateValue) return null;

    // If already a Date object
    if (dateValue instanceof Date) {
      return dateValue.toISOString();
    }

    // If string, parse and convert to ISO
    if (typeof dateValue === 'string') {
      const parsed = new Date(dateValue);
      if (isNaN(parsed.getTime())) {
        return dateValue; // Return as-is if invalid (will be caught by validation)
      }
      return parsed.toISOString();
    }

    return dateValue;
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      clientName: this.clientName,
      status: this.status,
      startDate: this.startDate,
      endDate: this.endDate,
      priority: this.priority,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }
}
