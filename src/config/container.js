import { createDatabase } from '../db/database.js';
import { SQLiteProjectStore } from '../store/SQLiteProjectStore.js';
import { ProjectService } from '../services/ProjectService.js';
import { ProjectController } from '../controllers/ProjectController.js';

/**
 * Dependency Injection Container
 * Creates and wires up all dependencies
 * Enables testing, modularity, and swappable implementations
 */
export class Container {
  constructor(options = {}) {
    this.options = options;
    this.instances = new Map();
  }

  /**
   * Initialize all dependencies
   */
  async initialize() {
    // Database
    const dbManager = createDatabase(this.options.dbPath);
    await dbManager.seed();
    this.instances.set('dbManager', dbManager);
    this.instances.set('db', dbManager.getDatabase());

    // Store
    const projectStore = new SQLiteProjectStore(dbManager.getDatabase());
    this.instances.set('projectStore', projectStore);

    // Services
    const projectService = new ProjectService(projectStore);
    this.instances.set('projectService', projectService);

    // Controllers
    const projectController = new ProjectController(projectService);
    this.instances.set('projectController', projectController);

    return this;
  }

  /**
   * Get instance by name
   */
  get(name) {
    if (!this.instances.has(name)) {
      throw new Error(`Instance '${name}' not found in container`);
    }
    return this.instances.get(name);
  }

  /**
   * Shutdown - cleanup resources
   */
  async shutdown() {
    const dbManager = this.instances.get('dbManager');
    if (dbManager) {
      dbManager.close();
    }
  }
}

/**
 * Create and initialize container
 */
export async function createContainer(options = {}) {
  const container = new Container(options);
  await container.initialize();
  return container;
}

/**
 * Create test container with in-memory database
 */
export async function createTestContainer() {
  return createContainer({ dbPath: ':memory:' });
}
