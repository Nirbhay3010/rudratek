/**
 * In-memory data store for projects
 * Structured as if persistence existed - uses Map for O(1) lookups
 * Thread-safe for single-threaded Node.js environment
 *
 * Memory leak prevention: Automatically cleans up old soft-deleted projects
 */
export class ProjectStore {
  constructor() {
    this.projects = new Map(); // id -> Project
    this.deletedProjects = new Map(); // id -> deletedAt timestamp
    this.maxDeletedRetention = 30 * 24 * 60 * 60 * 1000; // 30 days in milliseconds

    // Schedule cleanup every 24 hours
    this.cleanupInterval = setInterval(() => this.cleanupDeletedProjects(), 24 * 60 * 60 * 1000);
  }

  /**
   * Create a new project
   */
  create(project) {
    this.projects.set(project.id, project);
    return project;
  }

  /**
   * Find project by ID
   * Returns null if not found or soft-deleted
   */
  findById(id) {
    const project = this.projects.get(id);
    if (!project || project.isDeleted) {
      return null;
    }
    return project;
  }

  /**
   * Find all non-deleted projects with optional pagination
   * @param {Object} options - Pagination options
   * @param {number} options.limit - Maximum number of results
   * @param {number} options.offset - Number of results to skip
   */
  findAll(options = {}) {
    let results = Array.from(this.projects.values()).filter(p => !p.isDeleted);

    // Apply pagination if specified
    if (options.limit !== undefined || options.offset !== undefined) {
      const offset = options.offset || 0;
      const limit = options.limit || results.length;
      results = results.slice(offset, offset + limit);
    }

    return results;
  }

  /**
   * Count total non-deleted projects
   */
  count() {
    return Array.from(this.projects.values()).filter(p => !p.isDeleted).length;
  }

  /**
   * Update an existing project
   */
  update(id, updates) {
    const project = this.projects.get(id);
    if (!project || project.isDeleted) {
      return null;
    }

    Object.assign(project, updates, {
      updatedAt: new Date().toISOString()
    });

    return project;
  }

  /**
   * Soft delete a project
   * Tracks deletion time for cleanup
   */
  softDelete(id) {
    const project = this.projects.get(id);
    if (!project || project.isDeleted) {
      return false;
    }

    project.isDeleted = true;
    project.updatedAt = new Date().toISOString();

    // Track deletion time for cleanup
    this.deletedProjects.set(id, Date.now());

    return true;
  }

  /**
   * Cleanup old soft-deleted projects to prevent memory leak
   * Removes projects deleted more than maxDeletedRetention ago
   */
  cleanupDeletedProjects() {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [id, deletedAt] of this.deletedProjects.entries()) {
      if (now - deletedAt > this.maxDeletedRetention) {
        this.projects.delete(id);
        this.deletedProjects.delete(id);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      console.log(`Cleaned up ${cleanedCount} old deleted projects`);
    }

    return cleanedCount;
  }

  /**
   * Stop the cleanup interval (useful for testing)
   */
  stopCleanup() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /**
   * Reset store (useful for testing)
   */
  reset() {
    this.projects.clear();
    this.deletedProjects.clear();
  }

  /**
   * Check if project exists (including soft-deleted)
   */
  exists(id) {
    return this.projects.has(id);
  }
}

// Singleton instance
export const projectStore = new ProjectStore();
