const express = require('express');
const router = express.Router();
const {
  submitEntry,
  getMyEntries,
  getPrefill,
  updateEntry,
  uploadSlipForEntry,
  reviewEntries,
  approveEntry,
  rejectEntry,
  correctEntry,
  getVerifiedBooks,
  downloadSlip,
} = require('../controllers/entryController');
const { protect, authorizeRole, verifyMovieAccess } = require('../middleware/authMiddleware');
const { readOnlyGuard } = require('../middleware/permissionMiddleware');
const { upload } = require('../utils/slipUpload');

router.use(protect, readOnlyGuard);

// Exhibitor
router.post('/', authorizeRole('exhibitor'), submitEntry);
router.get('/my', authorizeRole('exhibitor'), getMyEntries);
router.get('/prefill', authorizeRole('exhibitor'), getPrefill);

// Admin / Manager review
router.get('/review', authorizeRole('admin', 'manager'), reviewEntries);
router.get('/verified-books/:movie_id', authorizeRole('admin', 'manager', 'producer'), verifyMovieAccess, getVerifiedBooks);
router.get('/:id/slip', authorizeRole('admin', 'manager'), downloadSlip);

// Exhibitor edits & slip upload
router.put('/:id', authorizeRole('exhibitor'), updateEntry);
router.post('/:id/slip', authorizeRole('exhibitor'), upload.single('slip'), uploadSlipForEntry);

// Admin decisions
router.put('/:id/approve', authorizeRole('admin'), approveEntry);
router.put('/:id/reject', authorizeRole('admin'), rejectEntry);
router.post('/:id/correct', authorizeRole('admin'), correctEntry);

module.exports = router;
