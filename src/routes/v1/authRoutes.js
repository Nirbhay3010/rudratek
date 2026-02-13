import express from 'express';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { generateToken } from '../../middleware/auth.js';
import { AppError } from '../../utils/errors.js';
import { HTTP_STATUS, ROLE_PERMISSIONS } from '../../config/constants.js';
import { authLimiter } from '../../middleware/rateLimiter.js';
import { requireJSON } from '../../middleware/validation.js';

/**
 * Create auth routes
 * @param {Database} db - SQLite database instance
 */
export function createAuthRoutes(db) {
  const router = express.Router();

  router.use(requireJSON);

  /**
   * POST /api/v1/auth/login
   * Authenticate user and return JWT token
   */
  router.post('/login', authLimiter, (req, res, next) => {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        throw new AppError('username and password are required', HTTP_STATUS.BAD_REQUEST);
      }

      // Look up user
      const user = db.prepare(
        'SELECT * FROM users WHERE username = ?'
      ).get(username);

      if (!user) {
        throw new AppError('Invalid credentials', HTTP_STATUS.UNAUTHORIZED);
      }

      // Verify password
      const isValid = bcrypt.compareSync(password, user.password_hash);

      if (!isValid) {
        throw new AppError('Invalid credentials', HTTP_STATUS.UNAUTHORIZED);
      }

      // Get permissions for role
      const permissions = ROLE_PERMISSIONS[user.role] || [];

      // Generate token
      const token = generateToken({
        id: user.id,
        username: user.username,
        role: user.role,
        permissions
      });

      res.json({
        success: true,
        data: {
          token,
          user: {
            id: user.id,
            username: user.username,
            email: user.email,
            role: user.role
          }
        }
      });
    } catch (error) {
      next(error);
    }
  });

  /**
   * POST /api/v1/auth/register
   * Register a new user
   */
  router.post('/register', authLimiter, (req, res, next) => {
    try {
      const { username, password, email, role } = req.body;

      if (!username || !password || !email) {
        throw new AppError('username, password, and email are required', HTTP_STATUS.BAD_REQUEST);
      }

      if (password.length < 6) {
        throw new AppError('Password must be at least 6 characters', HTTP_STATUS.BAD_REQUEST);
      }

      // Check if username or email already exists
      const existing = db.prepare(
        'SELECT id FROM users WHERE username = ? OR email = ?'
      ).get(username, email);

      if (existing) {
        throw new AppError('Username or email already taken', HTTP_STATUS.CONFLICT);
      }

      // Only allow 'user' and 'viewer' roles via registration. Admin must be created manually
      const userRole = (role === 'viewer') ? 'viewer' : 'user';

      const passwordHash = bcrypt.hashSync(password, 10);
      const now = new Date().toISOString();
      const userId = randomUUID();

      db.prepare(`
        INSERT INTO users (id, username, password_hash, email, role, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(userId, username, passwordHash, email, userRole, now, now);

      const permissions = ROLE_PERMISSIONS[userRole] || [];

      const token = generateToken({
        id: userId,
        username,
        role: userRole,
        permissions
      });

      res.status(HTTP_STATUS.CREATED).json({
        success: true,
        data: {
          token,
          user: {
            id: userId,
            username,
            email,
            role: userRole
          }
        }
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
