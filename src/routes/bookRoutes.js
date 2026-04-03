const express = require('express');
const router = express.Router();
const { createBook, listBooks, getBook, updateBook, deleteBook } = require('../controllers/bookController');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { searchLimiter } = require('../middleware/rateLimiter');
const { createBookSchema, updateBookSchema } = require('../utils/validators');

// All book routes require authentication
router.use(authenticate);

router.get('/',searchLimiter, listBooks);   // rate-limited: search/list is frequent
router.get('/:id', getBook);
router.post('/',validate(createBookSchema),createBook);
router.put('/:id', validate(updateBookSchema),updateBook);
router.delete('/:id',deleteBook);

module.exports = router;
