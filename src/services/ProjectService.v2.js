import { Project } from '../models/Project.js';
import { validateProjectCreation, validateStatusTransition, validateListQuery } from '../utils/validation.js';
import { AppError } from '../utils/errors.js';
import { HTTP_STATUS, SORT_FIELDS } from '../config/constants.js';

/**
 * Project Service with Dependency Injection
 * No longer uses singleton pattern - store is injected
 */
export class ProjectService {
  constructor(projectStore) {
    if (!projectStore) {
      throw new Error('ProjectStore is required');
    }
    this.store = projectStore;
  }

  /**
   * Create a new project
   */
  async createProject(projectData) {
    validateProjectCreation(projectData);

    // Check for duplicate (same name + client)
    const existing = this.store.findAll({
      limit: 1
    });

    // Simple duplicate check - in production, this would be a DB constraint
    const allProjects = this.store.findAll();
    const duplicate = allProjects.find(p =>
      p.name.toLowerCase() === projectData.name.trim().toLowerCase() &&
      p.clientName.toLowerCase() === projectData.clientName.trim().toLowerCase()
    );

    if (duplicate) {
      throw new AppError(
        'A project with this name and client already exists',
        HTTP_STATUS.CONFLICT
      );
    }

    const project = new Project({
      name: projectData.name.trim(),
      clientName: projectData.clientName.trim(),
      status: projectData.status,
      startDate: projectData.startDate,
      endDate: projectData.endDate,
      priority: projectData.priority
    });

    return this.store.create(project);
  }

  /**
   * Get project by ID
   */
  async getProjectById(id) {
    const project = this.store.findById(id);

    if (!project) {
      throw new AppError('Project not found', HTTP_STATUS.NOT_FOUND);
    }

    return project;
  }

  /**
   * List projects with optional filtering, sorting, and pagination
   * Now delegates all query logic to store layer
   */
  async listProjects(query = {}) {
    validateListQuery(query);

    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.max(0, parseInt(query.limit, 10) || 0);
    const offset = limit > 0 ? (page - 1) * limit : 0;

    // Sanitize search term
    let sanitizedSearch = null;
    if (query.search) {
      sanitizedSearch = String(query.search).trim().slice(0, 100);
      if (!sanitizedSearch) {
        sanitizedSearch = null; // Empty after sanitization
      }
    }

    // Delegate to store - clean separation of concerns!
    const projects = this.store.findAll({
      status: query.status,
      search: sanitizedSearch,
      sortField: this._mapSortField(query.sort || SORT_FIELDS.CREATED_AT),
      sortOrder: 'DESC',
      limit: limit || undefined,
      offset: offset || undefined
    });

    // Get count with same filters
    const totalCount = this.store.count({
      status: query.status,
      search: sanitizedSearch
    });

    return {
      data: projects,
      pagination: {
        page,
        limit,
        total: totalCount,
        totalPages: limit > 0 ? Math.ceil(totalCount / limit) : 1,
        hasNextPage: limit > 0 && page * limit < totalCount,
        hasPreviousPage: page > 1
      }
    };
  }

  /**
   * Update project status
   * Fixed: Check return value to handle race conditions
   */
  async updateProjectStatus(id, newStatus) {
    const project = await this.getProjectById(id);

    validateStatusTransition(project.status, newStatus);

    const updatedProject = this.store.update(id, { status: newStatus });

    // Handle race condition: project could have been deleted between check and update
    if (!updatedProject) {
      throw new AppError('Project not found or was deleted', HTTP_STATUS.NOT_FOUND);
    }

    return updatedProject;
  }

  /**
   * Delete project (soft delete)
   * Fixed: Check return value from softDelete
   */
  async deleteProject(id) {
    const project = this.store.findById(id);

    if (!project) {
      throw new AppError('Project not found', HTTP_STATUS.NOT_FOUND);
    }

    const deleted = this.store.softDelete(id);

    if (!deleted) {
      throw new AppError('Project not found or already deleted', HTTP_STATUS.NOT_FOUND);
    }
  }

  /**
   * Map API sort field to database column
   */
  _mapSortField(sortField) {
    const mapping = {
      [SORT_FIELDS.CREATED_AT]: 'created_at',
      [SORT_FIELDS.START_DATE]: 'start_date',
      'createdAt': 'created_at',
      'startDate': 'start_date'
    };

    return mapping[sortField] || 'created_at';
  }
}
