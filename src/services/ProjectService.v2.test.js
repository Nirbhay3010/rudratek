import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { ProjectService } from './ProjectService.v2.js';
import { SQLiteProjectStore } from '../store/SQLiteProjectStore.js';
import { DatabaseManager } from '../db/database.js';
import { PROJECT_STATUS } from '../config/constants.js';

describe('ProjectService (v2 with SQLite)', () => {
  let service;
  let store;
  let dbManager;

  beforeEach(() => {
    // Create in-memory database for testing
    dbManager = new DatabaseManager(':memory:');
    dbManager.initialize();

    store = new SQLiteProjectStore(dbManager.getDatabase());
    service = new ProjectService(store);
  });

  afterEach(() => {
    if (dbManager) {
      dbManager.close();
    }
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

      // Verify date normalization (BUG FIX #3)
      assert.ok(project.startDate.endsWith('Z'));
      assert.ok(project.createdAt.includes('T'));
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

    it('should reject duplicate project', async () => {
      const projectData = {
        name: 'Test Project',
        clientName: 'Test Client',
        startDate: '2024-01-01T00:00:00.000Z'
      };

      await service.createProject(projectData);

      // Try to create duplicate
      await assert.rejects(
        async () => await service.createProject(projectData),
        (err) => {
          assert.strictEqual(err.statusCode, 409);
          assert.ok(err.message.includes('already exists'));
          return true;
        }
      );
    });

    it('should normalize dates to ISO format', async () => {
      const projectData = {
        name: 'Test Project',
        clientName: 'Test Client',
        startDate: '2024-02-10', // Date only (no time)
        endDate: '2024-03-10T00:00:00Z' // With time but no milliseconds
      };

      const project = await service.createProject(projectData);

      // Both should be normalized to full ISO with Z suffix
      assert.ok(project.startDate.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/));
      assert.ok(project.endDate.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/));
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
        async () => await service.getProjectById('550e8400-e29b-41d4-a716-446655440000'),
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

    it('should paginate results', async () => {
      const result = await service.listProjects({ limit: 2, page: 1 });
      assert.strictEqual(result.data.length, 2);
      assert.strictEqual(result.pagination.total, 3);
      assert.strictEqual(result.pagination.totalPages, 2);
      assert.strictEqual(result.pagination.hasNextPage, true);
    });

    it('should sanitize search input', async () => {
      // Very long search string
      const longSearch = 'A'.repeat(1000);
      const result = await service.listProjects({ search: longSearch });

      // Should truncate to 100 chars
      assert.strictEqual(result.data.length, 0); // No matches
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
        async () => await service.deleteProject('550e8400-e29b-41d4-a716-446655440000'),
        (err) => {
          assert.strictEqual(err.statusCode, 404);
          return true;
        }
      );
    });

    it('should throw error when deleting already deleted project', async () => {
      const project = await service.createProject({
        name: 'Test Project',
        clientName: 'Test Client',
        startDate: '2024-01-01T00:00:00.000Z'
      });

      await service.deleteProject(project.id);

      // Try to delete again
      await assert.rejects(
        async () => await service.deleteProject(project.id),
        (err) => {
          assert.strictEqual(err.statusCode, 404);
          return true;
        }
      );
    });
  });
});
