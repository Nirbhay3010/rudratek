import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync, mkdirSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Database initialization and management
 * Uses SQLite for persistent storage with better-sqlite3
 */
export class DatabaseManager {
  constructor(dbPath = null) {
    // Default to data directory
    if (!dbPath) {
      const dataDir = join(dirname(__dirname), '..', 'data');
      if (!existsSync(dataDir)) {
        mkdirSync(dataDir, { recursive: true });
      }
      dbPath = join(dataDir, 'projects.db');
    }

    this.dbPath = dbPath;
    this.db = null;
  }

  /**
   * Initialize database connection and schema
   */
  initialize() {
    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL'); // Write-Ahead Logging for better concurrency
    this.db.pragma('foreign_keys = ON');  // Enable foreign key constraints

    this.createTables();
    this.createIndexes();

    return this.db;
  }

  /**
   * Create database tables
   */
  createTables() {
    // Projects table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        client_name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        start_date TEXT NOT NULL,
        end_date TEXT,
        priority TEXT NOT NULL DEFAULT 'medium',
        is_deleted INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK(status IN ('active', 'on_hold', 'completed')),
        CHECK(priority IN ('low', 'medium', 'high')),
        CHECK(is_deleted IN (0, 1))
      )
    `);

    // Users table for authentication
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL DEFAULT 'user',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK(role IN ('user', 'admin', 'viewer'))
      )
    `);

    // API keys table for service-to-service auth
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        key_hash TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        permissions TEXT NOT NULL,
        expires_at TEXT,
        created_at TEXT NOT NULL,
        last_used_at TEXT
      )
    `);
  }

  /**
   * Create indexes for performance
   */
  createIndexes() {
    // Project indexes
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_projects_status
      ON projects(status) WHERE is_deleted = 0
    `);

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_projects_created_at
      ON projects(created_at) WHERE is_deleted = 0
    `);

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_projects_start_date
      ON projects(start_date) WHERE is_deleted = 0
    `);

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_projects_is_deleted
      ON projects(is_deleted)
    `);

    // Full-text search index for name and client_name
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_projects_name
      ON projects(name COLLATE NOCASE) WHERE is_deleted = 0
    `);

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_projects_client_name
      ON projects(client_name COLLATE NOCASE) WHERE is_deleted = 0
    `);

    // CRITICAL FIX: Unique composite index to prevent duplicates
    this.db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_unique_name_client
      ON projects(name COLLATE NOCASE, client_name COLLATE NOCASE) WHERE is_deleted = 0
    `);

    // User indexes
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_users_username
      ON users(username)
    `);

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_users_email
      ON users(email)
    `);
  }

  /**
   * Seed initial data (optional)
   */
  async seed() {
    // Check if we already have data
    const count = this.db.prepare('SELECT COUNT(*) as count FROM projects').get();
    if (count.count > 0) {
      return; // Already seeded
    }

    // Add sample admin user (password: admin123)
    const bcrypt = await import('bcryptjs');
    const passwordHash = bcrypt.default.hashSync('admin123', 10);

    const { randomUUID } = await import('crypto');

    this.db.prepare(`
      INSERT INTO users (id, username, password_hash, email, role, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      'admin',
      passwordHash,
      'admin@example.com',
      'admin',
      new Date().toISOString(),
      new Date().toISOString()
    );

    console.log('Database seeded with admin user (username: admin, password: admin123)');
  }

  /**
   * Close database connection
   */
  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  /**
   * Get database instance
   */
  getDatabase() {
    if (!this.db) {
      throw new Error('Database not initialized. Call initialize() first.');
    }
    return this.db;
  }

  /**
   * Clean up old soft-deleted records
   * @param {number} daysOld - Delete records older than this many days
   */
  cleanupDeletedProjects(daysOld = 30) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const result = this.db.prepare(`
      DELETE FROM projects
      WHERE is_deleted = 1
      AND updated_at < ?
    `).run(cutoffDate.toISOString());

    return result.changes;
  }
}

/**
 * Create a database manager instance
 * @param {string} dbPath - Optional path to database file
 * @returns {DatabaseManager}
 */
export function createDatabase(dbPath = null) {
  const manager = new DatabaseManager(dbPath);
  manager.initialize();
  return manager;
}
