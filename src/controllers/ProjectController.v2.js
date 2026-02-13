import { HTTP_STATUS } from '../config/constants.js';
import { AppError } from '../utils/errors.js';
import { ProjectDTO } from '../dto/ProjectDTO.js';

/**
 * Project Controller with Dependency Injection
 * Uses DTOs for responses (decouples API from domain model)
 */
export class ProjectController {
  constructor(projectService) {
    if (!projectService) {
      throw new Error('ProjectService is required');
    }
    this.service = projectService;
  }

  /**
   * POST /projects - Create a new project
   */
  async createProject(req, res, next) {
    try {
      const project = await this.service.createProject(req.body);

      res.status(HTTP_STATUS.CREATED).json({
        success: true,
        data: new ProjectDTO(project) // Use DTO
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /projects - List all projects with optional filters and pagination
   */
  async listProjects(req, res, next) {
    try {
      const result = await this.service.listProjects(req.query);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: ProjectDTO.toList(result.data), // Use DTO
        pagination: result.pagination
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /projects/:id - Get a specific project
   */
  async getProject(req, res, next) {
    try {
      const project = await this.service.getProjectById(req.params.id);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: new ProjectDTO(project) // Use DTO
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /projects/:id/status - Update project status
   */
  async updateProjectStatus(req, res, next) {
    try {
      const { status } = req.body;

      // Validate status is provided
      if (!status) {
        throw new AppError('status is required', HTTP_STATUS.BAD_REQUEST);
      }

      const project = await this.service.updateProjectStatus(req.params.id, status);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: new ProjectDTO(project) // Use DTO
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /projects/:id - Delete a project (soft delete)
   */
  async deleteProject(req, res, next) {
    try {
      await this.service.deleteProject(req.params.id);
      res.status(HTTP_STATUS.NO_CONTENT).send();
    } catch (error) {
      next(error);
    }
  }
}
