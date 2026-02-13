import { Project } from '../models/Project.js';
import { projectStore } from '../store/ProjectStore.js';
import { validateProjectCreation, validateStatusTransition, validateListQuery } from '../utils/validation.js';
import { AppError } from '../utils/errors.js';
import { HTTP_STATUS, SORT_FIELDS } from '../config/constants.js';

export class ProjectService {
  /**
   * Create a new project
   */
  async createProject(projectData) {
    validateProjectCreation(projectData);

    const project = new Project({
      name: projectData.name.trim(),
      clientName: projectData.clientName.trim(),
      status: projectData.status,
      startDate: projectData.startDate,
      endDate: projectData.endDate,
      priority: projectData.priority
    });

    return projectStore.create(project);
  }

  /**
   * Get project by ID
   */
  async getProjectById(id) {
    const project = projectStore.findById(id);

    if (!project) {
      throw new AppError('Project not found', HTTP_STATUS.NOT_FOUND);
    }

    return project;
  }

  /**
   * List projects with optional filtering, sorting, and pagination
   */
  async listProjects(query = {}) {
    validateListQuery(query);

    // Get total count before pagination
    const totalCount = projectStore.count();

    let projects = projectStore.findAll();

    // Filter by status
    if (query.status) {
      projects = projects.filter(p => p.status === query.status);
    }

    // Filter by search term (matches name or clientName)
    if (query.search) {
      // Sanitize search term: ensure string type, limit length, trim whitespace
      const searchTerm = String(query.search).trim().slice(0, 100).toLowerCase();

      if (searchTerm) {  // Only filter if search term is non-empty after sanitization
        projects = projects.filter(p =>
          p.name.toLowerCase().includes(searchTerm) ||
          p.clientName.toLowerCase().includes(searchTerm)
        );
      }
    }

    // Get filtered count before pagination
    const filteredCount = projects.length;

    // Sort projects
    if (query.sort) {
      projects = this._sortProjects(projects, query.sort);
    } else {
      // Default sort by createdAt descending
      projects = this._sortProjects(projects, SORT_FIELDS.CREATED_AT);
    }

    // Apply pagination if specified
    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 0; // 0 means no limit

    if (limit > 0) {
      const offset = (page - 1) * limit;
      projects = projects.slice(offset, offset + limit);
    }

    return {
      data: projects,
      pagination: {
        page,
        limit,
        total: filteredCount,
        totalPages: limit > 0 ? Math.ceil(filteredCount / limit) : 1,
        hasNextPage: limit > 0 && page * limit < filteredCount,
        hasPreviousPage: page > 1
      }
    };
  }

  /**
   * Update project status
   * Fixed: Check return value to handle race conditions where project is deleted/modified
   */
  async updateProjectStatus(id, newStatus) {
    const project = await this.getProjectById(id);

    validateStatusTransition(project.status, newStatus);

    const updatedProject = projectStore.update(id, { status: newStatus });

    // Handle race condition: project could have been deleted between check and update
    if (!updatedProject) {
      throw new AppError('Project not found or was deleted', HTTP_STATUS.NOT_FOUND);
    }

    return updatedProject;
  }

  /**
   * Delete project (soft delete)
   * Fixed: Check return value from softDelete to catch race conditions
   */
  async deleteProject(id) {
    const project = projectStore.findById(id);

    if (!project) {
      throw new AppError('Project not found', HTTP_STATUS.NOT_FOUND);
    }

    const deleted = projectStore.softDelete(id);

    // Handle case where project was already deleted (race condition)
    if (!deleted) {
      throw new AppError('Project not found or already deleted', HTTP_STATUS.NOT_FOUND);
    }
  }

  /**
   * Helper method to sort projects
   * Fixed: Handle null/undefined values and invalid dates
   */
  _sortProjects(projects, sortField) {
    return projects.sort((a, b) => {
      const aDate = a[sortField];
      const bDate = b[sortField];

      // Handle null/undefined - push to end
      if (!aDate && !bDate) return 0;
      if (!aDate) return 1;
      if (!bDate) return -1;

      const aValue = new Date(aDate).getTime();
      const bValue = new Date(bDate).getTime();

      // Handle invalid dates (NaN) - push to end
      if (isNaN(aValue) && isNaN(bValue)) return 0;
      if (isNaN(aValue)) return 1;
      if (isNaN(bValue)) return -1;

      return bValue - aValue; // Descending order (newest first)
    });
  }
}

export const projectService = new ProjectService();
