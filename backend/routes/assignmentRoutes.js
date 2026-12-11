const express = require('express');
const router = express.Router();
const {
  createAssignments,
  getAssignmentsByMovie,
  getMyAssignments,
  removeAssignment,
  getAssignmentsByExhibitor,
} = require('../controllers/assignmentController');
const { protect, admin, authorizeRole } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/mine', authorizeRole('exhibitor'), getMyAssignments);
router.post('/', admin, createAssignments);
router.get('/exhibitor/:exhibitor_id', admin, getAssignmentsByExhibitor);
router.delete('/:assignment_id', admin, removeAssignment);
router.get('/movie/:movie_id', admin, getAssignmentsByMovie);

module.exports = router;
