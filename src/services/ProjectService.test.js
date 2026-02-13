import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { ProjectService } from './ProjectService.js';
import { projectStore } from '../store/ProjectStore.js';
import { PROJECT_STATUS } from '../config/constants.js';

describe('ProjectService', () => {
  let service;

  beforeEach(() => {
    // Clear store before each test using public reset method
    projectStore.reset();
    service = new ProjectService();
  });

  describe('createProject', () => {
    it('should create a valid project', async () => {
      const projectData = {
        name: 'Test Project',
        clientName: 'Test Client',
        startDate: '2024-01-01T00:00:00.000Z',
        endDate: '2024-12-31T00:00:00.000Z'
      };

      const project = await service.createProject(projectData);

      assert.strictEqual(project.name, 'Test Project');
      assert.strictEqual(project.clientName, 'Test Client');
      assert.strictEqual(project.status, PROJECT_STATUS.ACTIVE);
      assert.ok(project.id);
      assert.ok(project.createdAt);
    });

    it('should reject project with missing required fields', async () => {
      await assert.rejects(
        async () => await service.createProject({}),
        (err) => {
          assert.strictEqual(err.statusCode, 400);
          return true;
        }
      );
    });

    it('should reject project with endDate before startDate', async () => {
      const projectData = {
        name: 'Test Project',
        clientName: 'Test Client',
        startDate: '2024-12-31T00:00:00.000Z',
        endDate: '2024-01-01T00:00:00.000Z'
      };

      await assert.rejects(
        async () => await service.createProject(projectData),
        (err) => {
          assert.ok(err.message.includes('endDate cannot be before startDate'));
          return true;
        }
      );
    });

    it('should reject invalid status', async () => {
      const projectData = {
        name: 'Test Project',
        clientName: 'Test Client',
        startDate: '2024-01-01T00:00:00.000Z',
        status: 'invalid_status'
      };

      await assert.rejects(
        async () => await service.createProject(projectData),
        (err) => {
          assert.strictEqual(err.statusCode, 400);
          return true;
        }
      );
    });
  });

  describe('getProjectById', () => {
    it('should return existing project', async () => {
      const created = await service.createProject({
        name: 'Test Project',
        clientName: 'Test Client',
        startDate: '2024-01-01T00:00:00.000Z'
      });

      const found = await service.getProjectById(created.id);
      assert.strictEqual(found.id, created.id);
    });

    it('should throw error for non-existent project', async () => {
      await assert.rejects(
        async () => await service.getProjectById('non-existent-id'),
        (err) => {
          assert.strictEqual(err.statusCode, 404);
          assert.strictEqual(err.message, 'Project not found');
          return true;
        }
      );
    });
  });

  describe('listProjects', () => {
    beforeEach(async () => {
      // Create test projects
      await service.createProject({
        name: 'Active Project',
        clientName: 'Client A',
        startDate: '2024-01-01T00:00:00.000Z',
        status: PROJECT_STATUS.ACTIVE
      });

      await service.createProject({
        name: 'On Hold Project',
        clientName: 'Client B',
        startDate: '2024-02-01T00:00:00.000Z',
        status: PROJECT_STATUS.ON_HOLD
      });

      await service.createProject({
        name: 'Completed Project',
        clientName: 'Client C',
        startDate: '2024-03-01T00:00:00.000Z',
        status: PROJECT_STATUS.COMPLETED
      });
    });

    it('should return all projects', async () => {
      const result = await service.listProjects();
      assert.strictEqual(result.data.length, 3);
      assert.ok(result.pagination);
    });

    it('should filter by status', async () => {
      const result = await service.listProjects({ status: PROJECT_STATUS.ACTIVE });
      assert.strictEqual(result.data.length, 1);
      assert.strictEqual(result.data[0].status, PROJECT_STATUS.ACTIVE);
    });

    it('should filter by search term', async () => {
      const result = await service.listProjects({ search: 'Client B' });
      assert.strictEqual(result.data.length, 1);
      assert.strictEqual(result.data[0].clientName, 'Client B');
    });

    it('should combine filters', async () => {
      const result = await service.listProjects({
        status: PROJECT_STATUS.ACTIVE,
        search: 'Client A'
      });
      assert.strictEqual(result.data.length, 1);
    });

    it('should return empty array when no matches', async () => {
      const result = await service.listProjects({ search: 'nonexistent' });
      assert.strictEqual(result.data.length, 0);
    });
  });

  describe('updateProjectStatus', () => {
    it('should allow active to on_hold transition', async () => {
      const project = await service.createProject({
        name: 'Test Project',
        clientName: 'Test Client',
        startDate: '2024-01-01T00:00:00.000Z',
        status: PROJECT_STATUS.ACTIVE
      });

      const updated = await service.updateProjectStatus(project.id, PROJECT_STATUS.ON_HOLD);
      assert.strictEqual(updated.status, PROJECT_STATUS.ON_HOLD);
    });

    it('should allow active to completed transition', async () => {
      const project = await service.createProject({
        name: 'Test Project',
        clientName: 'Test Client',
        startDate: '2024-01-01T00:00:00.000Z',
        status: PROJECT_STATUS.ACTIVE
      });

      const updated = await service.updateProjectStatus(project.id, PROJECT_STATUS.COMPLETED);
      assert.strictEqual(updated.status, PROJECT_STATUS.COMPLETED);
    });

    it('should prevent transitions from completed', async () => {
      const project = await service.createProject({
        name: 'Test Project',
        clientName: 'Test Client',
        startDate: '2024-01-01T00:00:00.000Z',
        status: PROJECT_STATUS.COMPLETED
      });

      await assert.rejects(
        async () => await service.updateProjectStatus(project.id, PROJECT_STATUS.ACTIVE),
        (err) => {
          assert.strictEqual(err.statusCode, 409);
          assert.ok(err.message.includes('Completed projects are final'));
          return true;
        }
      );
    });

    it('should prevent invalid status', async () => {
      const project = await service.createProject({
        name: 'Test Project',
        clientName: 'Test Client',
        startDate: '2024-01-01T00:00:00.000Z',
        status: PROJECT_STATUS.ACTIVE
      });

      await assert.rejects(
        async () => await service.updateProjectStatus(project.id, 'invalid'),
        (err) => {
          assert.strictEqual(err.statusCode, 400);
          return true;
        }
      );
    });
  });

  describe('deleteProject', () => {
    it('should soft delete a project', async () => {
      const project = await service.createProject({
        name: 'Test Project',
        clientName: 'Test Client',
        startDate: '2024-01-01T00:00:00.000Z'
      });

      await service.deleteProject(project.id);

      const result = await service.listProjects();
      assert.strictEqual(result.data.length, 0);
    });

    it('should throw error when deleting non-existent project', async () => {
      await assert.rejects(
        async () => await service.deleteProject('non-existent-id'),
        (err) => {
          assert.strictEqual(err.statusCode, 404);
          return true;
        }
      );
    });
  });
});
