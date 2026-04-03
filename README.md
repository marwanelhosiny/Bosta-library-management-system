# 📚 Library Management System

A production-ready RESTful API built with **Node.js**, **Express**, and **PostgreSQL** for managing books, borrowers, and the borrowing process.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Database Schema](#database-schema)
- [Getting Started](#getting-started)
  - [Local Setup](#local-setup)
  - [Docker Setup](#docker-setup)
- [API Reference](#api-reference)
  - [Authentication](#authentication)
  - [Books](#books)
  - [Borrowers](#borrowers)
  - [Borrowing](#borrowing)
  - [Reports](#reports)
- [Design Decisions](#design-decisions)

---

## Features

### Core
- ✅ Full CRUD for Books (with full-text search on title/author)
- ✅ Full CRUD for Borrowers
- ✅ Checkout & Return workflow (transactional, race-condition safe)
- ✅ Overdue tracking
- ✅ JWT Authentication (Bearer token)

### Bonus
- ✅ Analytical reports with CSV & XLSX export
- ✅ Rate limiting (search + checkout endpoints)
- ✅ Docker + docker-compose
- ✅ Input validation (Joi) + SQL injection prevention (parameterized queries)

---

## Tech Stack

| Layer       | Technology                          |
|-------------|-------------------------------------|
| Runtime     | Node.js 20                          |
| Framework   | Express 4                           |
| Database    | PostgreSQL 16                       |
| DB Driver   | node-postgres (pg)                  |
| Validation  | Joi                                 |
| Auth        | bcryptjs + jsonwebtoken             |
| Rate Limit  | express-rate-limit                  |
| CSV Export  | json2csv                            |
| XLSX Export | ExcelJS                             |
| Security    | helmet, cors                        |
| Container   | Docker + docker-compose             |

---

## Database Schema

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          LIBRARY MANAGEMENT SYSTEM                          │
└─────────────────────────────────────────────────────────────────────────────┘

┌──────────────────┐          ┌──────────────────────────┐          ┌──────────────────┐
│      users       │          │    borrowing_records      │          │      books       │
├──────────────────┤          ├──────────────────────────┤          ├──────────────────┤
│ id         PK    │          │ id           PK           │          │ id         PK    │
│ name             │          │ borrower_id  FK ──────────┼──────────│ title            │
│ email      UNIQUE│          │ book_id      FK ──────────┼──┐       │ author           │
│ password         │          │ checkout_date             │  │       │ isbn       UNIQUE│
│ role             │          │ due_date                  │  │       │ available_qty    │
│ created_at       │          │ return_date (NULL=active) │  │       │ shelf_location   │
│ updated_at       │          │ created_at                │  │       │ created_at       │
└──────────────────┘          │ updated_at                │  │       │ updated_at       │
                              └──────────────────────────┘  │       └──────────────────┘
┌──────────────────┐                       │                 │
│    borrowers     │                       │                 │
├──────────────────┤                       │                 │
│ id         PK ───┼───────────────────────┘                 │
│ name             │                                         │
│ email      UNIQUE│◄────────────────────────────────────────┘
│ registered_date  │         (borrower_id FK → borrowers.id)
│ created_at       │         (book_id FK → books.id)
│ updated_at       │
└──────────────────┘

Indexes:
  books.title        → GIN full-text index (plainto_tsquery)
  books.author       → GIN full-text index
  books.isbn         → B-tree (exact match)
  borrowers.email    → B-tree (exact match)
  borrowing.borrower → B-tree
  borrowing.book     → B-tree
  borrowing.due_date → B-tree (overdue queries)
  borrowing.return   → B-tree (active checkout filter)
```

---

## Getting Started

### Prerequisites
- Node.js ≥ 18
- PostgreSQL ≥ 14  **or**  Docker + Docker Compose

---

### Local Setup

**1. Clone and install**
```bash
git clone <your-repo-url>
cd library-management-system
npm install
```

**2. Configure environment**
```bash
cp .env.example .env
# Edit .env with your PostgreSQL credentials and a strong JWT_SECRET
```

**3. Create the database**
```sql
-- In psql or pgAdmin:
CREATE DATABASE library_db;
```

**4. Run migrations**
```bash
npm run migrate
```

**5. (Optional) Seed demo data**
```bash
npm run seed
# Creates admin@library.com / admin123 + sample books & borrowers
```

**6. Start the server**
```bash
npm run dev     # development (nodemon)
npm start       # production
```

The API will be available at `http://localhost:3000`.

---

### Docker Setup

**1. Configure environment**
```bash
cp .env.example .env
# Set DB_PASSWORD and JWT_SECRET at minimum
```

**2. Start all services**
```bash
docker-compose up --build
```

This will:
- Start a PostgreSQL 16 container
- Run migrations automatically
- Seed demo data
- Start the API on port 3000

**Stop services**
```bash
docker-compose down          # stop
docker-compose down -v       # stop + remove volumes (wipes DB)
```

---

## API Reference

All endpoints (except `/health` and `/api/auth/*`) require a **Bearer JWT token** in the `Authorization` header:

```
Authorization: Bearer <your_token>
```

---

### Authentication

#### `POST /api/auth/register`
Register a new admin/librarian account.

**Request body:**
```json
{
  "name":     "Jane Doe",
  "email":    "jane@library.com",
  "password": "secret123",
  "role":     "librarian"
}
```

**Response `201`:**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": { "id": 1, "name": "Jane Doe", "email": "jane@library.com", "role": "librarian" }
}
```

---

#### `POST /api/auth/login`
Authenticate and receive a JWT token.

**Request body:**
```json
{ "email": "admin@library.com", "password": "admin123" }
```

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "user":  { "id": 1, "name": "Admin User", "email": "admin@library.com", "role": "admin" }
  }
}
```

---

### Books

| Method | Endpoint         | Description                  | Rate Limited |
|--------|------------------|------------------------------|:------------:|
| GET    | /api/books       | List / search books          | ✅ 30/15min  |
| GET    | /api/books/:id   | Get a single book            |              |
| POST   | /api/books       | Add a new book               |              |
| PUT    | /api/books/:id   | Update a book                |              |
| DELETE | /api/books/:id   | Delete a book                |              |

#### Query parameters for `GET /api/books`
| Param   | Type   | Description                        |
|---------|--------|------------------------------------|
| search  | string | Full-text search on title          |
| author  | string | Filter by author (ILIKE)           |
| isbn    | string | Exact ISBN match                   |
| page    | number | Page number (default: 1)           |
| limit   | number | Results per page (default: 20)     |

#### Book object
```json
{
  "id": 1,
  "title": "Clean Code",
  "author": "Robert C. Martin",
  "isbn": "978-0132350884",
  "available_quantity": 5,
  "shelf_location": "A1-01",
  "created_at": "2024-01-15T10:00:00Z",
  "updated_at": "2024-01-15T10:00:00Z"
}
```

#### `POST /api/books` — required fields
```json
{
  "title":              "The Pragmatic Programmer",
  "author":             "Andrew Hunt",
  "isbn":               "978-0201616224",
  "available_quantity": 3,
  "shelf_location":     "A1-02"
}
```

---

### Borrowers

| Method | Endpoint            | Description           |
|--------|---------------------|-----------------------|
| GET    | /api/borrowers      | List all borrowers    |
| GET    | /api/borrowers/:id  | Get a borrower        |
| POST   | /api/borrowers      | Register a borrower   |
| PUT    | /api/borrowers/:id  | Update a borrower     |
| DELETE | /api/borrowers/:id  | Delete a borrower     |

#### `POST /api/borrowers`
```json
{ "name": "Alice Johnson", "email": "alice@example.com" }
```

---

### Borrowing

| Method | Endpoint                              | Description                        | Rate Limited  |
|--------|---------------------------------------|------------------------------------|:-------------:|
| GET    | /api/borrowing                        | List all records                   |               |
| GET    | /api/borrowing/overdue                | List all overdue records           |               |
| GET    | /api/borrowing/borrower/:borrower_id  | Books held by a borrower           |               |
| POST   | /api/borrowing/checkout               | Check out a book                   | ✅ 10/hour    |
| POST   | /api/borrowing/return                 | Return a book                      |               |

#### `POST /api/borrowing/checkout`
```json
{
  "borrower_id": 1,
  "book_id":     2,
  "due_date":    "2024-02-15"
}
```

#### `POST /api/borrowing/return`
```json
{ "borrower_id": 1, "book_id": 2 }
```

#### `GET /api/borrowing?status=active|returned`
Optional `status` query param to filter records.

#### Borrowing record object
```json
{
  "id": 1,
  "borrower_id": 1,
  "book_id": 2,
  "checkout_date": "2024-01-15",
  "due_date": "2024-02-15",
  "return_date": null,
  "title": "Clean Code",
  "author": "Robert C. Martin",
  "borrower_name": "Alice Johnson",
  "borrower_email": "alice@example.com"
}
```

---

### Reports *(Bonus)*

| Method | Endpoint                  | Description                           |
|--------|---------------------------|---------------------------------------|
| GET    | /api/reports/borrowings   | Borrowings report for a date range    |
| GET    | /api/reports/overdue      | Overdue borrows for a date range      |

#### Query parameters
| Param      | Type   | Required | Description                            |
|------------|--------|:--------:|----------------------------------------|
| start_date | date   | ✅       | ISO date e.g. `2024-01-01`            |
| end_date   | date   | ✅       | ISO date e.g. `2024-01-31`            |
| format     | string |          | `json` (default) \| `csv` \| `xlsx`   |

**Examples:**
```
GET /api/reports/borrowings?start_date=2024-01-01&end_date=2024-01-31&format=xlsx
GET /api/reports/overdue?start_date=2024-01-01&end_date=2024-01-31&format=csv
```

---

## Error Responses

All errors follow this shape:
```json
{
  "success": false,
  "message": "Human-readable error message",
  "details": ["Validation error 1", "Validation error 2"]
}
```

| Status | Meaning                                  |
|--------|------------------------------------------|
| 400    | Bad request / business rule violation    |
| 401    | Unauthenticated (missing/invalid token)  |
| 403    | Forbidden (insufficient role)            |
| 404    | Resource not found                       |
| 409    | Conflict (duplicate ISBN, active borrow) |
| 422    | Validation failed                        |
| 429    | Rate limit exceeded                      |
| 500    | Internal server error                    |

---

## Design Decisions

### Performance
- GIN indexes on `books.title` and `books.author` make full-text search fast at scale.
- B-tree indexes on all foreign keys and frequently filtered columns (`isbn`, `due_date`, `return_date`).
- Connection pooling (`max: 20`) for concurrent requests.

### Scalability
- Controllers are fully decoupled from routes — easy to add new features (e.g. reservations, reviews).
- Validation is schema-driven (Joi) — new fields require one-line changes.
- The reports module is independent and can be extended with new report types.

### Security
- All DB queries use **parameterized statements** (no string concatenation → no SQL injection).
- Passwords hashed with **bcrypt** (cost factor 10).
- **Helmet** sets secure HTTP headers.
- JWT authentication on all business endpoints.
- Input sanitized and unknown fields stripped by Joi (`stripUnknown: true`).
- Docker image runs as a **non-root user**.

### Transactional Integrity
- Checkout and return operations use `BEGIN / COMMIT / ROLLBACK` transactions.
- The book row is locked with `FOR UPDATE` during checkout to prevent race conditions on `available_quantity`.
- A `UNIQUE` constraint prevents duplicate active checkouts of the same book by the same borrower.
