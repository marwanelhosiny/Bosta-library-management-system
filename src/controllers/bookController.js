const pool = require('../config/database');
const { success, created, paginated, error, notFound, serverError } = require('../utils/response');

/**
 * POST /api/books
 * Add a new book.
 */
const createBook = async (req, res) => {
  const { title, author, isbn, available_quantity, shelf_location } = req.body;
  try {
    const { rows } = await pool.query(
      `INSERT INTO books (title, author, isbn, available_quantity, shelf_location)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [title, author, isbn, available_quantity, shelf_location]
    );
    return created(res, rows[0], 'Book added successfully');
  } catch (err) {
    if (err.code === '23505') {
      return error(res, `A book with ISBN "${isbn}" already exists`, 409);
    }
    return serverError(res, err);
  }
};

/**
 * GET /api/books
 * List all books with optional search (title, author, ISBN) and pagination.
 * Query params: search, author, isbn, page, limit
 */
const listBooks = async (req, res) => {
  const { search, author, isbn, page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;
  const params = [];
  const conditions = [];

  if (search) {
    params.push(search);
    // Full-text search on title using the GIN index
    conditions.push(`to_tsvector('english', title) @@ plainto_tsquery('english', $${params.length})`);
  }
  if (author) {
    params.push(`%${author}%`);
    conditions.push(`author ILIKE $${params.length}`);
  }
  if (isbn) {
    params.push(isbn);
    conditions.push(`isbn = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    // Count query (no limit/offset)
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM books ${where}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    // Data query
    const dataParams = [...params, limit, offset];
    const { rows } = await pool.query(
      `SELECT * FROM books ${where}
       ORDER BY created_at DESC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams
    );

    return paginated(res, rows, total, page, limit);
  } catch (err) {
    return serverError(res, err);
  }
};

/**
 * GET /api/books/:id
 * Get a single book by ID.
 */
const getBook = async (req, res) => {
  const { id } = req.params;
  try {
    const { rows } = await pool.query('SELECT * FROM books WHERE id = $1', [id]);
    if (!rows.length) return notFound(res, 'Book not found');
    return success(res, rows[0]);
  } catch (err) {
    return serverError(res, err);
  }
};

/**
 * PUT /api/books/:id
 * Update a book's details.
 */
const updateBook = async (req, res) => {
  const { id } = req.params;
  const fields = req.body;

  // Build a dynamic SET clause to update only provided fields
  const keys = Object.keys(fields);
  const setClause = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');
  const values = Object.values(fields);

  try {
    const { rows } = await pool.query(
      `UPDATE books
       SET ${setClause}, updated_at = NOW()
       WHERE id = $${keys.length + 1}
       RETURNING *`,
      [...values, id]
    );
    if (!rows.length) return notFound(res, 'Book not found');
    return success(res, rows[0], 'Book updated successfully');
  } catch (err) {
    if (err.code === '23505') {
      return error(res, 'A book with that ISBN already exists', 409);
    }
    return serverError(res, err);
  }
};

/**
 * DELETE /api/books/:id
 * Delete a book (only if no active borrowings).
 */
const deleteBook = async (req, res) => {
  const { id } = req.params;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Check for active (not returned) borrowings
    const activeCheck = await client.query(
      `SELECT id FROM borrowing_records
       WHERE book_id = $1 AND return_date IS NULL`,
      [id]
    );
    if (activeCheck.rows.length) {
      await client.query('ROLLBACK');
      return error(res, 'Cannot delete a book that is currently checked out', 409);
    }

    const { rows } = await client.query(
      'DELETE FROM books WHERE id = $1 RETURNING *',
      [id]
    );
    if (!rows.length) {
      await client.query('ROLLBACK');
      return notFound(res, 'Book not found');
    }

    await client.query('COMMIT');
    return success(res, rows[0], 'Book deleted successfully');
  } catch (err) {
    await client.query('ROLLBACK');
    return serverError(res, err);
  } finally {
    client.release();
  }
};

module.exports = { createBook, listBooks, getBook, updateBook, deleteBook };
