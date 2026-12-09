const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  requestOtp,
  verifyOtpLogin,
  refreshToken,
  changePassword,
  setupMfa,
  enableMfa,
  logoutAll,
} = require('../controllers/authController');
const { protect, authorizeRole } = require('../middleware/authMiddleware');

// Test route
router.get('/test', (_req, res) => res.json({ message: 'Test route working' }));

// Public
router.post('/login', loginUser);
router.post('/otp/request', requestOtp);
router.post('/otp/verify', verifyOtpLogin);

// Authenticated
router.post('/refresh', protect, refreshToken);
router.put('/password', protect, changePassword);
router.post('/mfa/setup', protect, authorizeRole('admin', 'manager', 'producer'), setupMfa);
router.post('/mfa/enable', protect, authorizeRole('admin', 'manager', 'producer'), enableMfa);
router.post('/logout-all', protect, logoutAll);

// Admin / founder creates users
router.post('/register', protect, authorizeRole('admin', 'founder'), registerUser);

module.exports = router;
