const express = require('express');
const router = express.Router();
const { createBorrower, listBorrowers, getBorrower, updateBorrower, deleteBorrower } = require('../controllers/borrowerController');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { createBorrowerSchema, updateBorrowerSchema } = require('../utils/validators');

router.use(authenticate);

router.get('/',listBorrowers);
router.get('/:id', getBorrower);
router.post('/',validate(createBorrowerSchema), createBorrower);
router.put('/:id',validate(updateBorrowerSchema),updateBorrower);
router.delete('/:id',deleteBorrower);

module.exports = router;
