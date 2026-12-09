const User = require('../models/User');
const Organisation = require('../models/Organisation');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { verifyTotp, generateSecret, otpauthUri } = require('../utils/totp');
const { createOtp, verifyOtp } = require('../utils/otp');
const { writeAudit } = require('../utils/audit');
const { sendEmail } = require('./notificationController');

const MFA_ROLES = ['admin', 'manager', 'producer'];

const generateToken = (user) =>
  jwt.sign(
    {
      user_id: user._id,
      role: user.role,
      organisation_id: user.organisation_id || null,
      tv: user.token_version || 0,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
  );

const publicUser = (user) => ({
  id: user._id,
  email: user.email,
  name: user.name,
  role: user.role,
  organisation_id: user.organisation_id || null,
  assigned_movie_id: user.assigned_movie_id || null,
  exhibitor_id: user.exhibitor_id || null,
  mfa_enabled: Boolean(user.mfa_enabled),
  must_change_password: Boolean(user.must_change_password),
});

// @desc    Register a new user inside the caller's tenant
// @route   POST /api/auth/register
// @access  Private (Admin, Founder)
const registerUser = async (req, res) => {
  const { name, email, password, role, assigned_movie_id, exhibitor_id } = req.body;

  if (!name || !email || !role) {
    return res.status(400).json({ message: 'name, email and role are required' });
  }
  if (role === 'founder' && req.user.role !== 'founder') {
    return res.status(403).json({ message: 'Only a founder can create founder accounts' });
  }
  if (role !== 'exhibitor' && (!password || password.length < 8)) {
    return res.status(400).json({ message: 'Password of at least 8 characters is required for this role' });
  }

  const organisationId =
    req.user.role === 'founder' ? req.body.organisation_id || null : req.user.organisation_id;

  try {
    const existing = await User.findOne({ email, organisation_id: organisationId });
    if (existing) return res.status(400).json({ message: 'A user with this email already exists in this organisation' });

    const salt = await bcrypt.genSalt(10);
    const user = await User.create({
      name,
      email,
      password_hash: password ? await bcrypt.hash(password, salt) : undefined,
      role,
      assigned_movie_id,
      exhibitor_id,
      organisation_id: organisationId,
      created_by: req.user._id,
    });

    await writeAudit({
      req,
      action: 'user.create',
      entityType: 'User',
      entityId: user._id,
      after: publicUser(user),
    });

    return res.status(201).json({ ...publicUser(user), token: generateToken(user) });
  } catch (error) {
    return res.status(500).json({ message: 'Could not create user' });
  }
};

// @desc    Password login (admin/manager/producer; exhibitor may use OTP)
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  const { email, password, movie_id, mfa_code, organisation_slug } = req.body;

  if (!email) return res.status(400).json({ message: 'Email is required' });

  try {
    let organisationId = null;
    if (organisation_slug) {
      const org = await Organisation.findOne({ slug: String(organisation_slug).toLowerCase() });
      if (!org) return res.status(401).json({ message: 'Invalid credentials' });
      organisationId = org._id;
    }

    const query = { email: String(email).toLowerCase(), status: 'active' };
    if (organisationId) query.organisation_id = organisationId;

    const candidates = await User.find(query);
    if (candidates.length === 0) {
      await writeAudit({ req, action: 'auth.login.failed', meta: { email, reason: 'not_found' } });
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    if (candidates.length > 1) {
      return res.status(400).json({
        message: 'This email is used by more than one distributor. Provide organisation_slug.',
      });
    }

    const user = candidates[0];

    // MFA gate for privileged roles.
    if (MFA_ROLES.includes(user.role)) {
      if (user.mfa_enabled) {
        if (!mfa_code) {
          return res.status(200).json({ mfa_required: true, message: 'Enter the code from your authenticator app' });
        }
        if (!verifyTotp(user.mfa_secret, mfa_code)) {
          await writeAudit({ req, action: 'auth.mfa.failed', entityType: 'User', entityId: user._id });
          return res.status(401).json({ message: 'Invalid authentication code' });
        }
      }
    }

    // Exhibitors normally use OTP; if a password exists, allow it as a fallback.
    if (password || user.role !== 'exhibitor') {
      if (!password) return res.status(400).json({ message: 'Password is required' });
      const isMatch = await user.matchPassword(password);
      if (!isMatch) {
        await writeAudit({ req, action: 'auth.login.failed', entityType: 'User', entityId: user._id, meta: { reason: 'bad_password' } });
        return res.status(401).json({ message: 'Invalid credentials' });
      }
    }

    if (user.role === 'manager' || user.role === 'producer') {
      if (!movie_id) return res.status(400).json({ message: 'Movie ID required for your role' });
      if (user.assigned_movie_id !== movie_id) {
        return res.status(403).json({ message: 'You are not assigned to this movie' });
      }
    }

    user.last_login = new Date();
    await user.save();

    await writeAudit({ req, action: 'auth.login.success', entityType: 'User', entityId: user._id });

    return res.status(200).json({ success: true, token: generateToken(user), user: publicUser(user) });
  } catch (error) {
    console.error('[auth] login error:', error.message);
    return res.status(500).json({ message: 'Sign-in failed' });
  }
};

// @desc    Request an exhibitor one-time code
// @route   POST /api/auth/otp/request
// @access  Public
const requestOtp = async (req, res) => {
  const { identifier } = req.body; // phone or email
  if (!identifier) return res.status(400).json({ message: 'Phone number or email is required' });

  try {
    const user = await User.findOne({
      status: 'active',
      role: 'exhibitor',
      $or: [{ phone: identifier }, { email: String(identifier).toLowerCase() }],
    });

    // Always respond the same way to avoid account enumeration.
    const response = { message: 'If the account exists, a code has been sent.' };
    if (!user) return res.status(200).json(response);

    const otp = createOtp(identifier);
    user.otp_hash = otp.hash;
    user.otp_expires_at = otp.expiresAt;
    await user.save();

    console.log(`[OTP] code for ${identifier}: ${otp.code}`);
    if (user.email) {
      await sendEmail({
        to: user.email,
        subject: 'Your MEDMS sign-in code',
        html: `<p>Your MEDMS sign-in code is <strong>${otp.code}</strong>. It expires in 10 minutes.</p>`,
      });
    }

    // DEMO_MODE returns the code so the pitch works without an SMS gateway.
    if (process.env.DEMO_MODE === 'true') response.dev_code = otp.code;

    await writeAudit({ req, action: 'auth.otp.requested', entityType: 'User', entityId: user._id });
    return res.status(200).json(response);
  } catch (error) {
    return res.status(500).json({ message: 'Could not send code' });
  }
};

// @desc    Verify an exhibitor one-time code and issue a token
// @route   POST /api/auth/otp/verify
// @access  Public
const verifyOtpLogin = async (req, res) => {
  const { identifier, code } = req.body;
  if (!identifier || !code) return res.status(400).json({ message: 'Identifier and code are required' });

  try {
    const user = await User.findOne({
      status: 'active',
      role: 'exhibitor',
      $or: [{ phone: identifier }, { email: String(identifier).toLowerCase() }],
    });

    if (!user || !verifyOtp({ code, hash: user.otp_hash, expiresAt: user.otp_expires_at, identifier })) {
      await writeAudit({ req, action: 'auth.otp.failed', meta: { identifier } });
      return res.status(401).json({ message: 'Invalid or expired code' });
    }

    user.otp_hash = null;
    user.otp_expires_at = null;
    user.last_login = new Date();
    await user.save();

    await writeAudit({ req, action: 'auth.login.success', entityType: 'User', entityId: user._id, meta: { method: 'otp' } });
    return res.status(200).json({ success: true, token: generateToken(user), user: publicUser(user) });
  } catch (error) {
    return res.status(500).json({ message: 'Sign-in failed' });
  }
};

// @desc    Refresh a valid session token
// @route   POST /api/auth/refresh
// @access  Private
const refreshToken = async (req, res) => {
  try {
    await writeAudit({ req, action: 'auth.refresh', entityType: 'User', entityId: req.user._id });
    return res.status(200).json({ success: true, token: generateToken(req.user), user: publicUser(req.user) });
  } catch (error) {
    return res.status(500).json({ message: 'Could not refresh session' });
  }
};

// @desc    Change the signed-in user's password (clears first-login flag)
// @route   PUT /api/auth/password
// @access  Private
const changePassword = async (req, res) => {
  const { current_password: currentPassword, new_password: newPassword } = req.body;
  if (!newPassword || String(newPassword).length < 8) {
    return res.status(400).json({ message: 'New password must be at least 8 characters' });
  }
  if (currentPassword && String(currentPassword) === String(newPassword)) {
    return res.status(400).json({ message: 'Choose a password different from the current one' });
  }

  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'Account not found' });

    // Accounts created via onboarding have a password; exhibitor OTP accounts
    // may not, in which case they can set one without proving an old password.
    if (user.password_hash) {
      if (!currentPassword) return res.status(400).json({ message: 'Current password is required' });
      const matches = await user.matchPassword(String(currentPassword));
      if (!matches) {
        await writeAudit({ req, action: 'auth.password_change.failed', entityType: 'User', entityId: user._id });
        return res.status(401).json({ message: 'Current password is incorrect' });
      }
    }

    const salt = await bcrypt.genSalt(10);
    user.password_hash = await bcrypt.hash(String(newPassword), salt);
    user.must_change_password = false;
    user.token_version = (user.token_version || 0) + 1;
    await user.save();

    await writeAudit({ req, action: 'auth.password_change', entityType: 'User', entityId: user._id });

    // Return a fresh token because the token_version bump revokes the old one.
    return res.json({
      success: true,
      message: 'Password updated',
      token: generateToken(user),
      user: publicUser(user),
    });
  } catch (error) {
    console.error('[auth] change password failed:', error.message);
    return res.status(500).json({ message: 'Could not update password' });
  }
};

// @desc    Begin MFA enrolment (returns a secret and otpauth URI)
// @route   POST /api/auth/mfa/setup
// @access  Private (admin/manager/producer)
const setupMfa = async (req, res) => {
  if (!MFA_ROLES.includes(req.user.role)) return res.status(403).json({ message: 'MFA is not enabled for this role' });
  try {
    const user = await User.findById(req.user._id);
    if (!user.mfa_secret) {
      user.mfa_secret = generateSecret();
      await user.save();
    }
    return res.json({
      secret: user.mfa_secret,
      otpauth_uri: otpauthUri({ secret: user.mfa_secret, label: user.email }),
      mfa_enabled: user.mfa_enabled,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Could not start MFA setup' });
  }
};

// @desc    Confirm MFA enrolment
// @route   POST /api/auth/mfa/enable
// @access  Private
const enableMfa = async (req, res) => {
  const { code } = req.body;
  try {
    const user = await User.findById(req.user._id);
    if (!user.mfa_secret) return res.status(400).json({ message: 'Start MFA setup first' });
    if (!verifyTotp(user.mfa_secret, code)) return res.status(400).json({ message: 'Invalid code' });

    user.mfa_enabled = true;
    user.token_version = (user.token_version || 0) + 1;
    await user.save();
    await writeAudit({ req, action: 'auth.mfa.enabled', entityType: 'User', entityId: user._id });
    return res.json({ message: 'MFA enabled. Please sign in again with your new token.', mfa_enabled: true });
  } catch (error) {
    return res.status(500).json({ message: 'Could not enable MFA' });
  }
};

// @desc    Revoke all sessions for the current user
// @route   POST /api/auth/logout-all
// @access  Private
const logoutAll = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    user.token_version = (user.token_version || 0) + 1;
    await user.save();
    await writeAudit({ req, action: 'auth.logout_all', entityType: 'User', entityId: user._id });
    return res.json({ message: 'All sessions revoked' });
  } catch (error) {
    return res.status(500).json({ message: 'Could not revoke sessions' });
  }
};

module.exports = {
  registerUser,
  loginUser,
  requestOtp,
  verifyOtpLogin,
  refreshToken,
  changePassword,
  setupMfa,
  enableMfa,
  logoutAll,
  generateToken,
};
