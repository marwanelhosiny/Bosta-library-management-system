const express = require('express');
const router = express.Router();
const {
  checkoutBook, returnBook, getBorrowerBooks, getOverdueBooks, listAllBorrowings
} = require('../controllers/borrowingController');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { checkoutLimiter } = require('../middleware/rateLimiter');
const { checkoutSchema, returnSchema } = require('../utils/validators');

router.use(authenticate);

router.get('/',listAllBorrowings);
router.get('/overdue',getOverdueBooks);
router.get('/borrower/:borrower_id',getBorrowerBooks);
router.post('/checkout', checkoutLimiter, validate(checkoutSchema),checkoutBook); // rate-limited
router.post('/return',validate(returnSchema),returnBook);

module.exports = router;
