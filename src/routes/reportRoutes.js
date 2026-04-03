const express = require('express');
const router = express.Router();
const { borrowingsReport, overdueReport } = require('../controllers/reportController');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { reportSchema } = require('../utils/validators');

router.use(authenticate);

// GET /api/reports/borrowings?start_date=2024-01-01&end_date=2024-01-31&format=json|csv|xlsx
router.get('/borrowings',validate(reportSchema, 'query'), borrowingsReport);

// GET /api/reports/overdue?start_date=2024-01-01&end_date=2024-01-31&format=json|csv|xlsx
router.get('/overdue',validate(reportSchema, 'query'), overdueReport);

module.exports = router;
