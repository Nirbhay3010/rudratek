/**
 * Data Transfer Object for Project
 * Decouples API responses from internal domain model
 * Allows API versioning and computed fields without polluting domain
 */
export class ProjectDTO {
  constructor(project, options = {}) {
    this.id = project.id;
    this.name = project.name;
    this.clientName = project.clientName;
    this.status = project.status;
    this.startDate = project.startDate;
    this.endDate = project.endDate;
    this.priority = project.priority;
    this.createdAt = project.createdAt;
    this.updatedAt = project.updatedAt;

    // Computed fields
    this.daysUntilStart = this._calculateDaysUntil(project.startDate);

    if (project.endDate) {
      this.daysUntilEnd = this._calculateDaysUntil(project.endDate);
      this.daysRemaining = this.daysUntilEnd;
      this.isOverdue = this.daysRemaining < 0 && project.status !== 'completed';
      this.duration = this._calculateDuration(project.startDate, project.endDate);
    }

    // Status indicators
    this.isActive = project.status === 'active';
    this.isOnHold = project.status === 'on_hold';
    this.isCompleted = project.status === 'completed';

    // Priority indicators
    this.isHighPriority = project.priority === 'high';

    // Optional metadata
    if (options.includeMetadata) {
      this.metadata = {
        version: '1.0',
        source: 'api',
        generatedAt: new Date().toISOString()
      };
    }

    // Don't include internal fields like isDeleted
  }

  /**
   * Calculate days until a given date
   */
  _calculateDaysUntil(dateString) {
    if (!dateString) return null;

    const target = new Date(dateString);
    const now = new Date();

    // Set both to midnight for accurate day calculation
    target.setHours(0, 0, 0, 0);
    now.setHours(0, 0, 0, 0);

    const diffTime = target - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    return diffDays;
  }

  /**
   * Calculate duration between two dates in days
   */
  _calculateDuration(startDate, endDate) {
    if (!startDate || !endDate) return null;

    const start = new Date(startDate);
    const end = new Date(endDate);

    const diffTime = end - start;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    return diffDays;
  }

  /**
   * Convert array of projects to DTOs
   */
  static toList(projects, options = {}) {
    return projects.map(project => new ProjectDTO(project, options));
  }

  /**
   * Create summary DTO (minimal fields for lists)
   */
  static toSummary(project) {
    return {
      id: project.id,
      name: project.name,
      clientName: project.clientName,
      status: project.status,
      priority: project.priority,
      startDate: project.startDate,
      endDate: project.endDate
    };
  }

  /**
   * Create summary list
   */
  static toSummaryList(projects) {
    return projects.map(project => ProjectDTO.toSummary(project));
  }
}
