const Joi = require('joi');

// ─── Books ───────────────────────────────────────────────────────────────────

const createBookSchema = Joi.object({
  title:Joi.string().trim().min(1).max(500).required(),
  author:Joi.string().trim().min(1).max(255).required(),
  isbn:Joi.string().trim().pattern(/^[0-9\-X]{10,20}$/).required().messages({ 'string.pattern.base': 'ISBN must be 10-20 characters (digits, hyphens, X)' }),
  available_quantity:Joi.number().integer().min(0).required(),
  shelf_location:Joi.string().trim().min(1).max(100).required(),
});

const updateBookSchema = Joi.object({
  title:Joi.string().trim().min(1).max(500),
  author:Joi.string().trim().min(1).max(255),
  isbn:Joi.string().trim().pattern(/^[0-9\-X]{10,20}$/).messages({ 'string.pattern.base': 'ISBN must be 10-20 characters (digits, hyphens, X)' }),
  available_quantity:Joi.number().integer().min(0),
  shelf_location:Joi.string().trim().min(1).max(100),
}).min(1); // at least one field required

// ─── Borrowers ───────────────────────────────────────────────────────────────

const createBorrowerSchema = Joi.object({
  name:Joi.string().trim().min(1).max(100).required(),
  email: Joi.string().trim().email().max(255).required(),
});

const updateBorrowerSchema = Joi.object({
  name:Joi.string().trim().min(1).max(100),
  email: Joi.string().trim().email().max(255),
}).min(1);

// ─── Borrowing ────────────────────────────────────────────────────────────────

const checkoutSchema = Joi.object({
  borrower_id:Joi.number().integer().positive().required(),
  book_id:Joi.number().integer().positive().required(),
  due_date: Joi.date().iso().min('now').required().messages({ 'date.min': 'Due date must be in the future' }),
});

const returnSchema = Joi.object({
  borrower_id:Joi.number().integer().positive().required(),
  book_id:Joi.number().integer().positive().required(),
});

// ─── Auth ─────────────────────────────────────────────────────────────────────

const registerUserSchema = Joi.object({
  name:Joi.string().trim().min(1).max(100).required(),
  email:Joi.string().trim().email().required(),
  password:Joi.string().min(6).max(128).required(),
  role:Joi.string().valid('admin', 'librarian').default('librarian'),
});

const loginSchema =Joi.object({
  email:Joi.string().trim().email().required(),
  password: Joi.string().required(),
});

// ─── Reports ──────────────────────────────────────────────────────────────────

const reportSchema = Joi.object({
  start_date: Joi.date().iso().required(),
  end_date:Joi.date().iso().min(Joi.ref('start_date')).required().messages({ 'date.min': 'end_date must be after start_date' }),
  format:Joi.string().valid('json', 'csv', 'xlsx').default('json'),
});

module.exports = {
  createBookSchema,
  updateBookSchema,
  createBorrowerSchema,
  updateBorrowerSchema,
  checkoutSchema,
  returnSchema,
  registerUserSchema,
  loginSchema,
  reportSchema,
};
