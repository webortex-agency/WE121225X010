const express = require('express');
const router = express.Router();
const { getMeter, closeMovie, listRecords, createInvoice, downloadInvoicePDF, exportBillingCSV } = require('../controllers/billingController');
const { protect, authorizeRole } = require('../middleware/authMiddleware');

router.use(protect, authorizeRole('admin'));

router.get('/meter', getMeter);
router.get('/records', listRecords);
router.post('/close/:movie_id', closeMovie);
router.post('/invoice', createInvoice);
router.get('/invoice/:id/pdf', downloadInvoicePDF);
router.get('/export.csv', exportBillingCSV);

module.exports = router;
