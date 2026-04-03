const pool = require('../config/database');
const { success, created, paginated, error, notFound, serverError } = require('../utils/response');

/**
 * POST /api/borrowing/checkout
 * Check out a book to a borrower. Uses a transaction to ensure consistency.
 */
const checkoutBook = async (req, res) => {
  const { borrower_id, book_id, due_date } = req.body;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Lock the book row to prevent race conditions on quantity
    const bookResult = await client.query(
      'SELECT * FROM books WHERE id = $1 FOR UPDATE',
      [book_id]
    );
    if (!bookResult.rows.length) {
      await client.query('ROLLBACK');
      return notFound(res, 'Book not found');
    }

    const book = bookResult.rows[0];
    if (book.available_quantity < 1) {
      await client.query('ROLLBACK');
      return error(res, 'No copies of this book are currently available', 409);
    }

    // Verify borrower exists
    const borrowerResult = await client.query(
      'SELECT id FROM borrowers WHERE id = $1',
      [borrower_id]
    );
    if (!borrowerResult.rows.length) {
      await client.query('ROLLBACK');
      return notFound(res, 'Borrower not found');
    }

    // Check for duplicate active checkout (borrower already has this book)
    const duplicateCheck = await client.query(
      `SELECT id FROM borrowing_records
       WHERE borrower_id = $1 AND book_id = $2 AND return_date IS NULL`,
      [borrower_id, book_id]
    );
    if (duplicateCheck.rows.length) {
      await client.query('ROLLBACK');
      return error(res, 'This borrower already has this book checked out', 409);
    }

    // Create borrowing record
    const { rows } = await client.query(
      `INSERT INTO borrowing_records (borrower_id, book_id, due_date)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [borrower_id, book_id, due_date]
    );

    // Decrement available quantity
    await client.query(
      'UPDATE books SET available_quantity = available_quantity - 1, updated_at = NOW() WHERE id = $1',
      [book_id]
    );

    await client.query('COMMIT');
    return created(res, rows[0], 'Book checked out successfully');
  } catch (err) {
    await client.query('ROLLBACK');
    return serverError(res, err);
  } finally {
    client.release();
  }
};

/**
 * POST /api/borrowing/return
 * Return a book.
 */
const returnBook = async (req, res) => {
  const { borrower_id, book_id } = req.body;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Find the active borrowing record
    const recordResult = await client.query(
      `SELECT * FROM borrowing_records
       WHERE borrower_id = $1 AND book_id = $2 AND return_date IS NULL`,
      [borrower_id, book_id]
    );
    if (!recordResult.rows.length) {
      await client.query('ROLLBACK');
      return notFound(res, 'No active checkout found for this borrower/book combination');
    }

    const record = recordResult.rows[0];

    // Mark as returned
    const { rows } = await client.query(
      `UPDATE borrowing_records
       SET return_date = CURRENT_DATE, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [record.id]
    );

    // Increment book quantity
    await client.query(
      'UPDATE books SET available_quantity = available_quantity + 1, updated_at = NOW() WHERE id = $1',
      [book_id]
    );

    await client.query('COMMIT');

    const wasOverdue = record.due_date < new Date();
    return success(res, rows[0], wasOverdue
      ? 'Book returned successfully (was overdue)'
      : 'Book returned successfully'
    );
  } catch (err) {
    await client.query('ROLLBACK');
    return serverError(res, err);
  } finally {
    client.release();
  }
};

/**
 * GET /api/borrowing/borrower/:borrower_id
 * Get all books currently checked out by a specific borrower.
 */
const getBorrowerBooks = async (req, res) => {
  const { borrower_id } = req.params;
  try {
    // Verify borrower exists
    const borrowerCheck = await pool.query('SELECT id FROM borrowers WHERE id = $1', [borrower_id]);
    if (!borrowerCheck.rows.length) return notFound(res, 'Borrower not found');

    const { rows } = await pool.query(
      `SELECT
         br.id          AS record_id,
         br.checkout_date,
         br.due_date,
         br.return_date,
         CASE WHEN br.due_date < CURRENT_DATE AND br.return_date IS NULL
              THEN true ELSE false END AS is_overdue,
         b.id           AS book_id,
         b.title,
         b.author,
         b.isbn,
         b.shelf_location
       FROM borrowing_records br
       JOIN books b ON b.id = br.book_id
       WHERE br.borrower_id = $1 AND br.return_date IS NULL
       ORDER BY br.due_date ASC`,
      [borrower_id]
    );
    return success(res, rows);
  } catch (err) {
    return serverError(res, err);
  }
};

/**
 * GET /api/borrowing/overdue
 * List all overdue borrowing records (past due_date, not yet returned).
 */
const getOverdueBooks = async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;

  try {
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM borrowing_records
       WHERE due_date < CURRENT_DATE AND return_date IS NULL`
    );
    const total = parseInt(countResult.rows[0].count);

    const { rows } = await pool.query(
      `SELECT
         br.id           AS record_id,
         br.checkout_date,
         br.due_date,
         (CURRENT_DATE - br.due_date) AS days_overdue,
         b.id            AS book_id,
         b.title,
         b.author,
         b.isbn,
         bw.id           AS borrower_id,
         bw.name         AS borrower_name,
         bw.email        AS borrower_email
       FROM borrowing_records br
       JOIN books b     ON b.id  = br.book_id
       JOIN borrowers bw ON bw.id = br.borrower_id
       WHERE br.due_date < CURRENT_DATE AND br.return_date IS NULL
       ORDER BY br.due_date ASC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    return paginated(res, rows, total, page, limit);
  } catch (err) {
    return serverError(res, err);
  }
};

/**
 * GET /api/borrowing
 * List all borrowing records (active and returned) with pagination.
 */
const listAllBorrowings = async (req, res) => {
  const { page = 1, limit = 20, status } = req.query;
  const offset = (page - 1) * limit;
  const params = [];
  let where = '';

  if (status === 'active') {
    where = 'WHERE br.return_date IS NULL';
  } else if (status === 'returned') {
    where = 'WHERE br.return_date IS NOT NULL';
  }

  try {
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM borrowing_records br ${where}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    const { rows } = await pool.query(
      `SELECT
         br.*,
         b.title, b.author, b.isbn,
         bw.name AS borrower_name, bw.email AS borrower_email
       FROM borrowing_records br
       JOIN books b     ON b.id  = br.book_id
       JOIN borrowers bw ON bw.id = br.borrower_id
       ${where}
       ORDER BY br.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    );

    return paginated(res, rows, total, page, limit);
  } catch (err) {
    return serverError(res, err);
  }
};

module.exports = { checkoutBook, returnBook, getBorrowerBooks, getOverdueBooks, listAllBorrowings };
