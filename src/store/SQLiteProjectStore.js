/**
 * SQLite-based Project Store
 * Implements efficient querying with indexes, transactions, and proper SQL operations
 */
export class SQLiteProjectStore {
  constructor(database) {
    this.db = database;
    this.prepareStatements();
  }

  /**
   * Prepare SQL statements for better performance
   */
  prepareStatements() {
    // Create
    this.stmtCreate = this.db.prepare(`
      INSERT INTO projects (
        id, name, client_name, status, start_date, end_date,
        priority, is_deleted, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Find by ID
    this.stmtFindById = this.db.prepare(`
      SELECT * FROM projects
      WHERE id = ? AND is_deleted = 0
    `);

    // Update
    this.stmtUpdate = this.db.prepare(`
      UPDATE projects
      SET name = ?, client_name = ?, status = ?, start_date = ?,
          end_date = ?, priority = ?, updated_at = ?
      WHERE id = ? AND is_deleted = 0
    `);

    // Soft delete
    this.stmtSoftDelete = this.db.prepare(`
      UPDATE projects
      SET is_deleted = 1, updated_at = ?
      WHERE id = ? AND is_deleted = 0
    `);

    // Count (base query, will be built dynamically)
    this.countBaseQuery = 'SELECT COUNT(*) as count FROM projects WHERE is_deleted = 0';
  }

  /**
   * Create a new project
   */
  create(project) {
    try {
      this.stmtCreate.run(
        project.id,
        project.name,
        project.clientName,
        project.status,
        project.startDate,
        project.endDate,
        project.priority,
        project.isDeleted ? 1 : 0,
        project.createdAt,
        project.updatedAt
      );
      return project;
    } catch (error) {
      // Check for unique constraint violation
      if (error.code?.startsWith('SQLITE_CONSTRAINT') || error.message?.includes('UNIQUE constraint')) {
        if (error.message?.includes('projects.name') || error.message?.includes('client_name')) {
          throw new Error('A project with this name and client already exists');
        }
        throw new Error('A project with this ID already exists');
      }
      throw error;
    }
  }

  /**
   * Find project by ID
   */
  findById(id) {
    const row = this.stmtFindById.get(id);
    return row ? this.rowToProject(row) : null;
  }

  /**
   * Find all projects with optional filtering, sorting, and pagination
   * @param {Object} options
   * @param {string} options.status - Filter by status
   * @param {string} options.search - Search in name and client_name
   * @param {string} options.sortField - Field to sort by (createdAt, startDate)
   * @param {string} options.sortOrder - Sort order (ASC, DESC)
   * @param {number} options.limit - Max number of results
   * @param {number} options.offset - Number of results to skip
   */
  findAll(options = {}) {
    const { status, search, sortField = 'created_at', sortOrder = 'DESC', limit, offset } = options;

    // Build query dynamically
    let query = 'SELECT * FROM projects WHERE is_deleted = 0';
    const params = [];

    // Filter by status
    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }

    // Search in name and client_name (case-insensitive)
    // CRITICAL FIX: Escape LIKE wildcards to prevent SQL injection
    if (search) {
      query += ' AND (name LIKE ? ESCAPE \'\\\' COLLATE NOCASE OR client_name LIKE ? ESCAPE \'\\\' COLLATE NOCASE)';
      // Escape special LIKE characters: %, _, and \
      const escapedSearch = search.replace(/[\\%_]/g, '\\$&');
      const searchPattern = `%${escapedSearch}%`;
      params.push(searchPattern, searchPattern);
    }

    // Sorting - validate sortField to prevent SQL injection
    const allowedSortFields = ['created_at', 'start_date', 'updated_at', 'name', 'client_name'];
    const safeSortField = allowedSortFields.includes(sortField) ? sortField : 'created_at';
    const safeSortOrder = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    query += ` ORDER BY ${safeSortField} ${safeSortOrder}`;

    // Pagination
    if (limit !== undefined && limit > 0) {
      query += ' LIMIT ?';
      params.push(limit);

      if (offset !== undefined && offset > 0) {
        query += ' OFFSET ?';
        params.push(offset);
      }
    }

    // Execute query
    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params);

    return rows.map(row => this.rowToProject(row));
  }

  /**
   * Count projects with optional filters
   */
  count(options = {}) {
    const { status, search } = options;

    let query = this.countBaseQuery;
    const params = [];

    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }

    if (search) {
      query += ' AND (name LIKE ? ESCAPE \'\\\' COLLATE NOCASE OR client_name LIKE ? ESCAPE \'\\\' COLLATE NOCASE)';
      // Escape special LIKE characters: %, _, and \
      const escapedSearch = search.replace(/[\\%_]/g, '\\$&');
      const searchPattern = `%${escapedSearch}%`;
      params.push(searchPattern, searchPattern);
    }

    const stmt = this.db.prepare(query);
    const result = stmt.get(...params);
    return result.count;
  }

  /**
   * Update project
   */
  update(id, updates) {
    // First, get the current project
    const current = this.findById(id);
    if (!current) {
      return null;
    }

    // Merge updates with current data
    const merged = {
      name: updates.name ?? current.name,
      clientName: updates.clientName ?? current.clientName,
      status: updates.status ?? current.status,
      startDate: updates.startDate ?? current.startDate,
      endDate: updates.endDate !== undefined ? updates.endDate : current.endDate,
      priority: updates.priority ?? current.priority,
      updatedAt: new Date().toISOString()
    };

    // Execute update
    const info = this.stmtUpdate.run(
      merged.name,
      merged.clientName,
      merged.status,
      merged.startDate,
      merged.endDate,
      merged.priority,
      merged.updatedAt,
      id
    );

    if (info.changes === 0) {
      return null;
    }

    // Return updated project
    return this.findById(id);
  }

  /**
   * Soft delete a project
   */
  softDelete(id) {
    const info = this.stmtSoftDelete.run(new Date().toISOString(), id);
    return info.changes > 0;
  }

  /**
   * Hard delete old soft-deleted projects
   */
  cleanupDeletedProjects(daysOld = 30) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const stmt = this.db.prepare(`
      DELETE FROM projects
      WHERE is_deleted = 1 AND updated_at < ?
    `);

    const info = stmt.run(cutoffDate.toISOString());
    return info.changes;
  }

  /**
   * Check if project exists (including soft-deleted)
   */
  exists(id) {
    const stmt = this.db.prepare('SELECT 1 FROM projects WHERE id = ?');
    const result = stmt.get(id);
    return result !== undefined;
  }

  /**
   * Begin a transaction
   */
  beginTransaction() {
    return new Transaction(this.db);
  }

  /**
   * Reset database (for testing)
   */
  reset() {
    this.db.prepare('DELETE FROM projects').run();
  }

  /**
   * Convert database row to Project object
   */
  rowToProject(row) {
    return {
      id: row.id,
      name: row.name,
      clientName: row.client_name,
      status: row.status,
      startDate: row.start_date,
      endDate: row.end_date,
      priority: row.priority,
      isDeleted: row.is_deleted === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}

/**
 * Transaction wrapper for atomic operations
 */
export class Transaction {
  constructor(db) {
    this.db = db;
    this.operations = [];
    this.isCommitted = false;
    this.isRolledBack = false;
  }

  /**
   * Execute operations within a transaction
   */
  execute(callback) {
    if (this.isCommitted || this.isRolledBack) {
      throw new Error('Transaction already completed');
    }

    const transaction = this.db.transaction(callback);

    try {
      const result = transaction();
      this.isCommitted = true;
      return result;
    } catch (error) {
      this.isRolledBack = true;
      throw error;
    }
  }
}
