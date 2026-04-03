const pool = require('./database');

const migrations = `
  -- Enable UUID extension
  CREATE EXTENSION IF NOT EXISTS "pgcrypto";

  -- ─────────────────────────────────────────────
  -- USERS (admin accounts for API authentication)
  -- ─────────────────────────────────────────────
  CREATE TABLE IF NOT EXISTS users (
    id        SERIAL PRIMARY KEY,
    name      VARCHAR(100) NOT NULL,
    email     VARCHAR(255) NOT NULL UNIQUE,
    password  VARCHAR(255) NOT NULL,
    role      VARCHAR(20)  NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'librarian')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- ─────────────────────────────────────────────
  -- BOOKS
  -- ─────────────────────────────────────────────
  CREATE TABLE IF NOT EXISTS books (
    id                SERIAL PRIMARY KEY,
    title             VARCHAR(500)  NOT NULL,
    author            VARCHAR(255)  NOT NULL,
    isbn              VARCHAR(20)   NOT NULL UNIQUE,
    available_quantity INT          NOT NULL DEFAULT 1 CHECK (available_quantity >= 0),
    shelf_location    VARCHAR(100)  NOT NULL,
    created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW()
  );

  -- Indexes for frequent search operations (title, author, ISBN)
  CREATE INDEX IF NOT EXISTS idx_books_title  ON books USING gin(to_tsvector('english', title));
  CREATE INDEX IF NOT EXISTS idx_books_author ON books USING gin(to_tsvector('english', author));
  CREATE INDEX IF NOT EXISTS idx_books_isbn   ON books (isbn);

  -- ─────────────────────────────────────────────
  -- BORROWERS
  -- ─────────────────────────────────────────────
  CREATE TABLE IF NOT EXISTS borrowers (
    id              SERIAL PRIMARY KEY,
    name            VARCHAR(100) NOT NULL,
    email           VARCHAR(255) NOT NULL UNIQUE,
    registered_date DATE         NOT NULL DEFAULT CURRENT_DATE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS idx_borrowers_email ON borrowers (email);

  -- ─────────────────────────────────────────────
  -- BORROWING RECORDS
  -- ─────────────────────────────────────────────
  CREATE TABLE IF NOT EXISTS borrowing_records (
    id           SERIAL PRIMARY KEY,
    borrower_id  INT         NOT NULL REFERENCES borrowers(id) ON DELETE CASCADE,
    book_id      INT         NOT NULL REFERENCES books(id)     ON DELETE CASCADE,
    checkout_date DATE       NOT NULL DEFAULT CURRENT_DATE,
    due_date      DATE       NOT NULL,
    return_date   DATE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- A borrower cannot have two active checkouts of the same book
    CONSTRAINT uq_active_checkout UNIQUE NULLS NOT DISTINCT (borrower_id, book_id, return_date)
  );

  CREATE INDEX IF NOT EXISTS idx_borrow_borrower   ON borrowing_records (borrower_id);
  CREATE INDEX IF NOT EXISTS idx_borrow_book        ON borrowing_records (book_id);
  CREATE INDEX IF NOT EXISTS idx_borrow_return_date ON borrowing_records (return_date);
  CREATE INDEX IF NOT EXISTS idx_borrow_due_date    ON borrowing_records (due_date);
`;

async function runMigrations() {
  const client = await pool.connect();
  try {
    console.log(' Running database migrations...');
    await client.query(migrations);
    console.log(' Migrations completed successfully');
  } catch (err) {
    console.error(' Migration failed:', err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigrations();
