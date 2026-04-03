const pool = require('../config/database');
const { success, created, paginated, error, notFound, serverError } = require('../utils/response');

/**
 * POST /api/borrowers
 * Register a new borrower.
 */
const createBorrower = async (req, res) => {
  const { name, email } = req.body;
  try {
    const { rows } = await pool.query(
      `INSERT INTO borrowers (name, email)
       VALUES ($1, $2)
       RETURNING *`,
      [name, email]
    );
    return created(res, rows[0], 'Borrower registered successfully');
  } catch (err) {
    if (err.code === '23505') {
      return error(res, `A borrower with email "${email}" already exists`, 409);
    }
    return serverError(res, err);
  }
};

/**
 * GET /api/borrowers
 * List all borrowers with optional search and pagination.
 */
const listBorrowers = async (req, res) => {
  const { search, page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;
  const params = [];
  let where = '';

  if (search) {
    params.push(`%${search}%`);
    where = `WHERE name ILIKE $1 OR email ILIKE $1`;
  }

  try {
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM borrowers ${where}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    const dataParams = [...params, limit, offset];
    const { rows } = await pool.query(
      `SELECT * FROM borrowers ${where}
       ORDER BY registered_date DESC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams
    );

    return paginated(res, rows, total, page, limit);
  } catch (err) {
    return serverError(res, err);
  }
};

/**
 * GET /api/borrowers/:id
 * Get a single borrower by ID.
 */
const getBorrower = async (req, res) => {
  const { id } = req.params;
  try {
    const { rows } = await pool.query('SELECT * FROM borrowers WHERE id = $1', [id]);
    if (!rows.length) return notFound(res, 'Borrower not found');
    return success(res, rows[0]);
  } catch (err) {
    return serverError(res, err);
  }
};

/**
 * PUT /api/borrowers/:id
 * Update a borrower's details.
 */
const updateBorrower = async (req, res) => {
  const { id } = req.params;
  const fields = req.body;

  const keys = Object.keys(fields);
  const setClause = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');

  try {
    const { rows } = await pool.query(
      `UPDATE borrowers
       SET ${setClause}, updated_at = NOW()
       WHERE id = $${keys.length + 1}
       RETURNING *`,
      [...Object.values(fields), id]
    );
    if (!rows.length) return notFound(res, 'Borrower not found');
    return success(res, rows[0], 'Borrower updated successfully');
  } catch (err) {
    if (err.code === '23505') {
      return error(res, 'A borrower with that email already exists', 409);
    }
    return serverError(res, err);
  }
};

/**
 * DELETE /api/borrowers/:id
 * Delete a borrower (only if no active borrowings).
 */
const deleteBorrower = async (req, res) => {
  const { id } = req.params;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const activeCheck = await client.query(
      `SELECT id FROM borrowing_records
       WHERE borrower_id = $1 AND return_date IS NULL`,
      [id]
    );
    if (activeCheck.rows.length) {
      await client.query('ROLLBACK');
      return error(res, 'Cannot delete a borrower who has unreturned books', 409);
    }

    const { rows } = await client.query(
      'DELETE FROM borrowers WHERE id = $1 RETURNING *',
      [id]
    );
    if (!rows.length) {
      await client.query('ROLLBACK');
      return notFound(res, 'Borrower not found');
    }

    await client.query('COMMIT');
    return success(res, rows[0], 'Borrower deleted successfully');
  } catch (err) {
    await client.query('ROLLBACK');
    return serverError(res, err);
  } finally {
    client.release();
  }
};

module.exports = { createBorrower, listBorrowers, getBorrower, updateBorrower, deleteBorrower };
