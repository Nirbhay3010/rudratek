import express from 'express';
import { authenticate, authorize, optionalAuthenticate } from '../../middleware/auth.js';
import { validateUUID, validateRequestBody, sanitizeInputs, requireJSON } from '../../middleware/validation.js';
import { strictLimiter } from '../../middleware/rateLimiter.js';
import { PERMISSIONS } from '../../config/constants.js';

/**
 * Create v1 project routes with authentication and validation
 * @param {ProjectController} projectController - Injected controller
 */
export function createProjectRoutes(projectController) {
  const router = express.Router();

  // All routes require JSON
  router.use(requireJSON);
  router.use(validateRequestBody);
  router.use(sanitizeInputs);

  // Create project
  router.post('/',
    strictLimiter, // Rate limit creates
    authenticate,
    authorize(PERMISSIONS.PROJECT_CREATE),
    (req, res, next) => projectController.createProject(req, res, next)
  );

  // List projects - optional auth (public but can have different behavior for authenticated users)
  router.get('/',
    optionalAuthenticate,
    (req, res, next) => projectController.listProjects(req, res, next)
  );

  // Get project by ID
  router.get('/:id',
    validateUUID('id'), // Validate UUID format
    optionalAuthenticate,
    (req, res, next) => projectController.getProject(req, res, next)
  );

  // Update project status
  router.patch('/:id/status',
    validateUUID('id'),
    strictLimiter,
    authenticate,
    authorize(PERMISSIONS.PROJECT_UPDATE),
    (req, res, next) => projectController.updateProjectStatus(req, res, next)
  );

  // Delete project
  router.delete('/:id',
    validateUUID('id'),
    strictLimiter,
    authenticate,
    authorize(PERMISSIONS.PROJECT_DELETE),
    (req, res, next) => projectController.deleteProject(req, res, next)
  );

  return router;
}
