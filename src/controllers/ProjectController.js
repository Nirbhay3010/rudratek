import { projectService } from '../services/ProjectService.js';
import { HTTP_STATUS } from '../config/constants.js';
import { AppError } from '../utils/errors.js';

export class ProjectController {
  /**
   * POST /projects - Create a new project
   */
  async createProject(req, res, next) {
    try {
      const project = await projectService.createProject(req.body);
      res.status(HTTP_STATUS.CREATED).json({
        success: true,
        data: project.toJSON()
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
      const result = await projectService.listProjects(req.query);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: result.data.map(p => p.toJSON()),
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
      const project = await projectService.getProjectById(req.params.id);
      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: project.toJSON()
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /projects/:id/status - Update project status
   * Fixed: Use AppError for consistent error handling
   */
  async updateProjectStatus(req, res, next) {
    try {
      const { status } = req.body;

      // Throw AppError instead of returning response directly
      if (!status) {
        throw new AppError('status is required', HTTP_STATUS.BAD_REQUEST);
      }

      const project = await projectService.updateProjectStatus(req.params.id, status);
      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: project.toJSON()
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
      await projectService.deleteProject(req.params.id);
      res.status(HTTP_STATUS.NO_CONTENT).send();
    } catch (error) {
      next(error);
    }
  }
}

export const projectController = new ProjectController();
