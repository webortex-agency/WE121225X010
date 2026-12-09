const express = require('express');
const router = express.Router();
const { getMyOrganisation, updateMyOrganisation, createOrganisation } = require('../controllers/organisationController');
const { protect, authorizeRole } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/me', authorizeRole('admin', 'manager'), getMyOrganisation);
router.put('/me', authorizeRole('admin'), updateMyOrganisation);
router.post('/', authorizeRole('founder'), createOrganisation);

module.exports = router;
