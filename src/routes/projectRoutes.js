import express from 'express';
import { projectController } from '../controllers/ProjectController.js';

const router = express.Router();

// Create project
router.post('/', (req, res, next) => projectController.createProject(req, res, next));

// List projects
router.get('/', (req, res, next) => projectController.listProjects(req, res, next));

// Get project by ID
router.get('/:id', (req, res, next) => projectController.getProject(req, res, next));

// Update project status
router.patch('/:id/status', (req, res, next) => projectController.updateProjectStatus(req, res, next));

// Delete project
router.delete('/:id', (req, res, next) => projectController.deleteProject(req, res, next));

export default router;
