const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  requestOtp,
  verifyOtpLogin,
  verifyMfaLogin,
  refreshToken,
  changePassword,
  setupMfa,
  enableMfa,
  listSessions,
  revokeSession,
  logout,
  logoutAll,
} = require('../controllers/authController');
const { protect, protectSetup, authorizeRole } = require('../middleware/authMiddleware');
const { requireJson } = require('../middleware/security');

router.use(requireJson);

// Public first factor and session endpoints
router.post('/login', loginUser);
router.post('/otp/request', requestOtp);
router.post('/otp/verify', verifyOtpLogin);
router.post('/mfa/verify', verifyMfaLogin);
router.post('/refresh', refreshToken);
router.post('/logout', logout);

// First-factor MFA enrolment (short-lived setup token only)
router.post('/mfa/setup', protectSetup, setupMfa);
router.post('/mfa/enable', protectSetup, enableMfa);

// Authenticated session/account endpoints
router.put('/password', protect, changePassword);
router.get('/sessions', protect, listSessions);
router.delete('/sessions/:id', protect, revokeSession);
router.post('/logout-all', protect, logoutAll);

// Admin / founder creates users
router.post('/register', protect, authorizeRole('admin', 'founder'), registerUser);

module.exports = router;
