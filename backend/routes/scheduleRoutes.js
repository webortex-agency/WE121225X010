const express = require('express');
const router = express.Router();
const { protect, authorizeRole } = require('../middleware/authMiddleware');
const { getSchedule, saveWeek } = require('../controllers/scheduleController');

router.use(protect);

router.get('/', authorizeRole('exhibitor', 'admin'), getSchedule);
router.put('/week', authorizeRole('exhibitor', 'admin'), saveWeek);

module.exports = router;
