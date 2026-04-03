const rateLimit = require('express-rate-limit');

/**
 * Search endpoint rate limiter — 30 requests per 15 minutes.
 * Applied to GET /api/books?search= and GET /api/borrowers
 */
const searchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many search requests. Please wait 15 minutes before trying again.',
  },
  keyGenerator: (req) => req.ip,
});

/**
 * Checkout endpoint rate limiter — 10 checkouts per hour per IP.
 * Prevents abuse of the borrowing process.
 */
const checkoutLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many checkout requests. Please wait an hour before trying again.',
  },
  keyGenerator: (req) => req.ip,
});

module.exports = { searchLimiter, checkoutLimiter };
