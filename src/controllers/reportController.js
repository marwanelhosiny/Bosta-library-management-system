const pool = require('../config/database');
const ExcelJS = require('exceljs');
const { Parser } = require('json2csv');
const { success, error, serverError } = require('../utils/response');

/**
 * Fetch borrowing data for a given date range.
 */
const fetchBorrowingData = async (start_date, end_date, overdueOnly = false) => {
  const overdueFilter = overdueOnly
    ? 'AND br.due_date < CURRENT_DATE AND br.return_date IS NULL'
    : '';

  const { rows } = await pool.query(
    `SELECT
       br.id             AS record_id,
       bw.name           AS borrower_name,
       bw.email          AS borrower_email,
       b.title           AS book_title,
       b.author          AS book_author,
       b.isbn,
       br.checkout_date,
       br.due_date,
       br.return_date,
       CASE WHEN br.return_date IS NULL AND br.due_date < CURRENT_DATE
            THEN true ELSE false END AS is_overdue,
       CASE WHEN br.return_date IS NOT NULL
            THEN (br.return_date - br.checkout_date)
            ELSE (CURRENT_DATE - br.checkout_date)
            END           AS borrow_duration_days
     FROM borrowing_records br
     JOIN borrowers bw ON bw.id = br.borrower_id
     JOIN books b      ON b.id  = br.book_id
     WHERE br.checkout_date BETWEEN $1 AND $2
     ${overdueFilter}
     ORDER BY br.checkout_date DESC`,
    [start_date, end_date]
  );
  return rows;
};

/**
 * GET /api/reports/borrowings
 * Analytical report of borrowings in a period. Supports JSON, CSV, XLSX.
 */
const borrowingsReport = async (req, res) => {
  const { start_date, end_date, format } = req.query;

  try {
    const data = await fetchBorrowingData(start_date, end_date);

    if (format === 'csv') return sendCSV(res, data, 'borrowings_report');
    if (format === 'xlsx') return sendXLSX(res, data, 'Borrowings Report', 'borrowings_report');

    // JSON: include analytics summary
    const summary = {
      total_records:    data.length,
      active_checkouts: data.filter((r) => !r.return_date).length,
      returned:         data.filter((r) =>  r.return_date).length,
      overdue:          data.filter((r) => r.is_overdue).length,
      avg_duration_days: data.length
        ? (data.reduce((s, r) => s + parseInt(r.borrow_duration_days), 0) / data.length).toFixed(1)
        : 0,
    };
    return success(res, { summary, records: data });
  } catch (err) {
    return serverError(res, err);
  }
};

/**
 * GET /api/reports/overdue
 * Overdue borrows report. Supports JSON, CSV, XLSX.
 */
const overdueReport = async (req, res) => {
  const { start_date, end_date, format } = req.query;

  try {
    const data = await fetchBorrowingData(start_date, end_date, true);

    if (format === 'csv')  return sendCSV(res, data, 'overdue_report');
    if (format === 'xlsx') return sendXLSX(res, data, 'Overdue Report', 'overdue_report');

    return success(res, { total_overdue: data.length, records: data });
  } catch (err) {
    return serverError(res, err);
  }
};

// ─── Export helpers ───────────────────────────────────────────────────────────

const CSV_FIELDS = [
  'record_id', 'borrower_name', 'borrower_email',
  'book_title', 'book_author', 'isbn',
  'checkout_date', 'due_date', 'return_date',
  'is_overdue', 'borrow_duration_days',
];

const sendCSV = (res, data, filename) => {
  try {
    const parser = new Parser({ fields: CSV_FIELDS });
    const csv = parser.parse(data);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
    return res.status(200).send(csv);
  } catch (err) {
    return serverError(res, err);
  }
};

const sendXLSX = async (res, data, sheetTitle, filename) => {
  try {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Library Management System';

    const sheet = workbook.addWorksheet(sheetTitle);

    // Define columns
    sheet.columns = [
      { header: 'Record ID',      key: 'record_id',           width: 10 },
      { header: 'Borrower Name',  key: 'borrower_name',       width: 20 },
      { header: 'Borrower Email', key: 'borrower_email',      width: 28 },
      { header: 'Book Title',     key: 'book_title',          width: 35 },
      { header: 'Author',         key: 'book_author',         width: 22 },
      { header: 'ISBN',           key: 'isbn',                width: 18 },
      { header: 'Checkout Date',  key: 'checkout_date',       width: 15 },
      { header: 'Due Date',       key: 'due_date',            width: 15 },
      { header: 'Return Date',    key: 'return_date',         width: 15 },
      { header: 'Overdue',        key: 'is_overdue',          width: 10 },
      { header: 'Duration (days)',key: 'borrow_duration_days',width: 16 },
    ];

    // Style header row
    sheet.getRow(1).font = { bold: true };
    sheet.getRow(1).fill = {
      type: 'pattern', pattern: 'solid',
      fgColor: { argb: 'FF1F3864' },
    };
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

    data.forEach((row) => sheet.addRow(row));

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.xlsx"`);

    await workbook.xlsx.write(res);
    return res.end();
  } catch (err) {
    return serverError(res, err);
  }
};

module.exports = { borrowingsReport, overdueReport };
