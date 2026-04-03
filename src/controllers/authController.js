const pool = require('../config/database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { success, created, error, serverError } = require('../utils/response');

/**
 * POST /api/auth/register
 * Register a new admin/librarian user.
 */
const register = async (req, res) => {
  const { name, email, password, role } = req.body;
  try {
    // Check duplicate
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length) {
      return error(res, `User with email "${email}" already exists`, 409);
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, created_at`,
      [name, email, hashedPassword, role || 'librarian']
    );

    return created(res, rows[0], 'User registered successfully');
  } catch (err) {
    return serverError(res, err);
  }
};

/**
 * POST /api/auth/login
 * Authenticate and receive a JWT token.
 */
const login = async (req, res) => {
  const { email, password } = req.body;
  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);

    // Use constant-time comparison to prevent timing attacks
    if (!rows.length || !(await bcrypt.compare(password, rows[0].password))) {
      return error(res, 'Invalid email or password', 401);
    }

    const user = rows[0];
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    return success(res, {
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    }, 'Login successful');
  } catch (err) {
    return serverError(res, err);
  }
};

module.exports = { register, login };
