const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Organisation = require('../models/Organisation');
const { generateSecret, otpauthUri, verifyTotpStep } = require('../utils/totp');
const { createOtp, verifyOtp } = require('../utils/otp');
const { encryptSecret, decryptSecret } = require('../utils/secretBox');
const { validatePassword } = require('../utils/passwordPolicy');
const { writeAudit } = require('../utils/audit');
const { sendEmail } = require('./notificationController');

const ACCESS_TTL = process.env.JWT_EXPIRES_IN || '15m';
const REFRESH_DAYS = Math.max(1, Number(process.env.REFRESH_TOKEN_DAYS) || 7);
const REMEMBER_DAYS = Math.max(REFRESH_DAYS, Number(process.env.REFRESH_TOKEN_REMEMBER_DAYS) || 30);
const MAX_FAILED_ATTEMPTS = Math.max(3, Number(process.env.AUTH_MAX_ATTEMPTS) || 5);
const LOCK_MINUTES = Math.max(5, Number(process.env.AUTH_LOCK_MINUTES) || 15);
const SESSION_LIMIT = Math.max(1, Number(process.env.AUTH_SESSION_LIMIT) || 10);
const MFA_TOKEN_TTL = '10m';
const DUMMY_HASH = bcrypt.hashSync('medms-invalid-password-placeholder', 10);

const hash = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

const timingSafeMatch = (left, right) => {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const normaliseRecoveryCode = (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

const hashRecoveryCode = (value) =>
  crypto
    .createHmac('sha256', process.env.MFA_RECOVERY_SECRET || process.env.JWT_SECRET || '')
    .update(normaliseRecoveryCode(value))
    .digest('hex');

const generateRecoveryCodes = (count = 10) => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codes = [];
  for (let i = 0; i < count; i += 1) {
    let body = '';
    for (let j = 0; j < 10; j += 1) body += alphabet[crypto.randomInt(0, alphabet.length)];
    codes.push(`${body.slice(0, 5)}-${body.slice(5)}`);
  }
  return codes;
};

const httpError = (status, message) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const jwtSecret = () => {
  if (!process.env.JWT_SECRET) throw httpError(500, 'Authentication is not configured');
  return process.env.JWT_SECRET;
};

const accessToken = (user, sid) =>
  jwt.sign(
    {
      user_id: user._id,
      role: user.role,
      organisation_id: user.organisation_id || null,
      tv: user.token_version || 0,
      sid,
      typ: 'access',
    },
    jwtSecret(),
    { expiresIn: ACCESS_TTL }
  );

const refreshTokenFor = (user, sid, remember) =>
  jwt.sign(
    {
      user_id: user._id,
      tv: user.token_version || 0,
      sid,
      typ: 'refresh',
    },
    jwtSecret(),
    { expiresIn: `${remember ? REMEMBER_DAYS : REFRESH_DAYS}d` }
  );

const mfaToken = (user, type, remember) =>
  jwt.sign(
    {
      user_id: user._id,
      tv: user.token_version || 0,
      typ: type,
      remember: Boolean(remember),
    },
    jwtSecret(),
    { expiresIn: MFA_TOKEN_TTL }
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

const deviceInfo = (req) => ({
  ip: req.ip || req.headers['x-forwarded-for'] || null,
  userAgent: String(req.headers['user-agent'] || '').slice(0, 300) || null,
});

const ensureOrganisationActive = async (user) => {
  if (user.role === 'founder') return;
  if (!user.organisation_id) throw httpError(403, 'Your account is not attached to an organisation');
  const organisation = await Organisation.findById(user.organisation_id).select('status');
  if (!organisation || organisation.status !== 'active') {
    throw httpError(403, 'This organisation is not active');
  }
};

const isLocked = (user) => Boolean(user?.lock_until && new Date(user.lock_until).getTime() > Date.now());

const lockMessage = (user) => {
  const minutes = Math.max(1, Math.ceil((new Date(user.lock_until).getTime() - Date.now()) / 60000));
  return `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
};

const recordFailure = async (user, req, reason) => {
  if (!user) {
    await writeAudit({ req, action: 'auth.login.failed', meta: { reason } });
    return;
  }
  user.failed_login_attempts = Number(user.failed_login_attempts || 0) + 1;
  user.last_failed_login_at = new Date();
  if (user.failed_login_attempts >= MAX_FAILED_ATTEMPTS) {
    user.lock_until = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
  }
  await user.save();
  await writeAudit({
    req,
    action: 'auth.login.failed',
    entityType: 'User',
    entityId: user._id,
    meta: { reason },
  });
};

const clearFailures = (user) => {
  user.failed_login_attempts = 0;
  user.lock_until = null;
  user.last_failed_login_at = null;
};

const issueSession = async (user, req, remember = false) => {
  if (!Array.isArray(user.sessions)) user.sessions = [];

  const now = Date.now();
  user.sessions = user.sessions.filter(
    (session) => !session.revoked_at && new Date(session.expires_at).getTime() > now
  );

  if (user.sessions.length >= SESSION_LIMIT) {
    user.sessions = user.sessions
      .sort((a, b) => new Date(a.last_used_at).getTime() - new Date(b.last_used_at).getTime())
      .slice(user.sessions.length - SESSION_LIMIT + 1);
  }

  const sid = crypto.randomBytes(32).toString('hex');
  const refreshToken = refreshTokenFor(user, sid, remember);
  const days = remember ? REMEMBER_DAYS : REFRESH_DAYS;
  const device = deviceInfo(req);

  user.sessions.push({
    sid_hash: hash(sid),
    refresh_hash: hash(refreshToken),
    created_at: new Date(),
    last_used_at: new Date(),
    expires_at: new Date(now + days * 24 * 60 * 60 * 1000),
    ip: device.ip,
    user_agent: device.userAgent,
    revoked_at: null,
  });
  await user.save();

  return {
    success: true,
    token: accessToken(user, sid),
    refresh_token: refreshToken,
    user: publicUser(user),
  };
};

const firstFactorResponse = (user, remember, method) => {
  const base = {
    success: true,
    first_factor: method,
    user: publicUser(user),
  };
  if (user.mfa_enabled) {
    return {
      ...base,
      mfa_required: true,
      challenge_token: mfaToken(user, 'mfa_challenge', remember),
      expires_in: 600,
      message: 'Enter the code from your authenticator app',
    };
  }
  return {
    ...base,
    mfa_setup_required: true,
    setup_token: mfaToken(user, 'mfa_setup', remember),
    expires_in: 600,
    message: 'Set up an authenticator app to finish signing in',
  };
};

const verifyPassword = async (user, password) => {
  if (!user.password_hash) {
    await bcrypt.compare(String(password || ''), DUMMY_HASH);
    return false;
  }
  return bcrypt.compare(String(password || ''), user.password_hash);
};

const findTenantUsers = async ({ email, organisationId }) => {
  const query = { email: String(email).toLowerCase(), status: 'active' };
  if (organisationId) query.organisation_id = organisationId;
  return User.find(query).select('+mfa_secret +sessions');
};

const completeFirstFactor = async (req, res, user, { remember, method }) => {
  await ensureOrganisationActive(user);
  clearFailures(user);
  await user.save();
  await writeAudit({
    req,
    action: 'auth.first_factor.success',
    entityType: 'User',
    entityId: user._id,
    meta: { method },
  });
  return res.status(200).json(firstFactorResponse(user, remember, method));
};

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
  if (!['admin', 'manager', 'producer', 'exhibitor', 'founder'].includes(role)) {
    return res.status(400).json({ message: 'Invalid role' });
  }
  if (role === 'founder' && req.user.role === 'founder' && req.body.organisation_id) {
    return res.status(400).json({ message: 'Founder accounts cannot be attached to an organisation' });
  }
  if ((role === 'manager' || role === 'producer') && !assigned_movie_id) {
    return res.status(400).json({ message: 'A movie assignment is required for this role' });
  }

  if (role !== 'exhibitor' || password) {
    const policy = validatePassword(password, { email });
    if (!policy.valid) return res.status(400).json({ message: policy.message });
  }

  const organisationId =
    req.user.role === 'founder' ? req.body.organisation_id || null : req.user.organisation_id;

  try {
    const existing = await User.findOne({ email, organisation_id: organisationId });
    if (existing) {
      return res.status(400).json({ message: 'A user with this email already exists in this organisation' });
    }

    const salt = await bcrypt.genSalt(12);
    const user = await User.create({
      name,
      email,
      password_hash: password ? await bcrypt.hash(password, salt) : undefined,
      role,
      assigned_movie_id: role === 'manager' || role === 'producer' ? assigned_movie_id : undefined,
      exhibitor_id: role === 'exhibitor' ? exhibitor_id : undefined,
      organisation_id: organisationId,
      created_by: req.user._id,
      must_change_password: true,
    });

    await writeAudit({
      req,
      action: 'user.create',
      entityType: 'User',
      entityId: user._id,
      after: publicUser(user),
    });

    return res.status(201).json(publicUser(user));
  } catch (error) {
    console.error('[auth] register error:', error.message);
    return res.status(500).json({ message: 'Could not create user' });
  }
};

// @desc    Password login. A correct password/OTP is only the first factor;
//          no access token is issued until MFA is enrolled and verified.
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  const { email, password, movie_id, organisation_slug, rememberMe, remember_me } = req.body;
  const remember = Boolean(rememberMe ?? remember_me);

  if (!email) return res.status(400).json({ message: 'Email is required' });

  try {
    let organisationId = null;
    if (organisation_slug) {
      const org = await Organisation.findOne({ slug: String(organisation_slug).toLowerCase() }).select(
        'status'
      );
      if (!org || org.status !== 'active') return res.status(401).json({ message: 'Invalid credentials' });
      organisationId = org._id;
    }

    const candidates = await findTenantUsers({ email, organisationId });
    if (candidates.length === 0) {
      await bcrypt.compare(String(password || ''), DUMMY_HASH);
      await writeAudit({ req, action: 'auth.login.failed', meta: { reason: 'not_found' } });
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    if (candidates.length > 1) {
      return res.status(400).json({
        message: 'This email is used by more than one distributor. Provide organisation_slug.',
      });
    }

    const user = candidates[0];
    if (isLocked(user)) {
      return res.status(429).json({ message: lockMessage(user) });
    }

    if (!password && user.role === 'exhibitor') {
      return res.status(400).json({ message: 'Enter your password or use a one-time code' });
    }
    if (!password) return res.status(400).json({ message: 'Password is required' });

    const isMatch = await verifyPassword(user, password);
    if (!isMatch) {
      await recordFailure(user, req, 'bad_password');
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    if (user.role === 'manager' || user.role === 'producer') {
      if (!movie_id) return res.status(400).json({ message: 'Movie ID required for your role' });
      if (user.assigned_movie_id !== movie_id) {
        await recordFailure(user, req, 'movie_mismatch');
        return res.status(403).json({ message: 'You are not assigned to this movie' });
      }
    }

    return completeFirstFactor(req, res, user, { remember, method: 'password' });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error('[auth] login error:', error.message);
    return res.status(500).json({ message: 'Sign-in failed' });
  }
};

// @desc    Request an exhibitor one-time code
// @route   POST /api/auth/otp/request
// @access  Public
const requestOtp = async (req, res) => {
  const { identifier } = req.body;
  if (!identifier) return res.status(400).json({ message: 'Phone number or email is required' });

  try {
    const user = await User.findOne({
      status: 'active',
      role: 'exhibitor',
      $or: [{ phone: identifier }, { email: String(identifier).toLowerCase() }],
    });

    const response = { message: 'If the account exists, a code has been sent.' };
    if (!user) return res.status(200).json(response);
    if (isLocked(user)) {
      return res.status(429).json({ message: lockMessage(user) });
    }
    if (user.otp_requested_at && Date.now() - new Date(user.otp_requested_at).getTime() < 60 * 1000) {
      return res.status(200).json(response);
    }

    const otp = createOtp(identifier);
    user.otp_hash = otp.hash;
    user.otp_expires_at = otp.expiresAt;
    user.otp_requested_at = new Date();
    await user.save();

    if (user.email) {
      await sendEmail({
        to: user.email,
        subject: 'Your MEDMS sign-in code',
        html: `<p>Your MEDMS sign-in code is <strong>${otp.code}</strong>. It expires in 10 minutes.</p>`,
      });
    }

    // Only an explicit non-production opt-in exposes the code. DEMO_MODE alone
    // must never turn an account into a public backdoor.
    if (process.env.ALLOW_DEMO_OTP === 'true' && process.env.NODE_ENV !== 'production') {
      response.dev_code = otp.code;
    }

    await writeAudit({ req, action: 'auth.otp.requested', entityType: 'User', entityId: user._id });
    return res.status(200).json(response);
  } catch (error) {
    console.error('[auth] OTP request error:', error.message);
    return res.status(500).json({ message: 'Could not send code' });
  }
};

// @desc    Verify an exhibitor one-time code (first factor)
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
    }).select('+mfa_secret +sessions');

    if (isLocked(user)) {
      return res.status(429).json({ message: lockMessage(user) });
    }

    if (!user || !verifyOtp({ code, hash: user.otp_hash, expiresAt: user.otp_expires_at, identifier })) {
      await recordFailure(user, req, 'bad_otp');
      return res.status(401).json({ message: 'Invalid or expired code' });
    }

    user.otp_hash = null;
    user.otp_expires_at = null;
    user.otp_requested_at = null;
    return completeFirstFactor(req, res, user, { remember: false, method: 'otp' });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error('[auth] OTP verify error:', error.message);
    return res.status(500).json({ message: 'Sign-in failed' });
  }
};

// @desc    Complete a password/OTP challenge with a TOTP or recovery code
// @route   POST /api/auth/mfa/verify
// @access  Public (requires short-lived challenge token)
const verifyMfaLogin = async (req, res) => {
  const { challenge_token: challengeToken, code, recovery_code: recoveryCode } = req.body;
  if (!challengeToken) return res.status(401).json({ message: 'Sign in again to continue' });
  if (!code && !recoveryCode) return res.status(400).json({ message: 'Enter an authenticator code' });

  try {
    const decoded = jwt.verify(challengeToken, jwtSecret());
    if (decoded.typ !== 'mfa_challenge') throw new Error('wrong token type');

    const user = await User.findById(decoded.user_id).select(
      '+mfa_secret +mfa_recovery_codes +sessions'
    );
    if (!user || user.status !== 'active') {
      return res.status(401).json({ message: 'Account unavailable' });
    }
    if (Number(decoded.tv) !== Number(user.token_version || 0)) {
      return res.status(401).json({ message: 'Challenge expired, sign in again' });
    }
    if (!user.mfa_enabled) {
      return res.status(409).json({ message: 'MFA is not enrolled for this account' });
    }
    if (isLocked(user)) return res.status(429).json({ message: lockMessage(user) });

    const secret = decryptSecret(user.mfa_secret);
    if (!secret) return res.status(500).json({ message: 'MFA is unavailable, contact your administrator' });

    let verified = false;
    if (recoveryCode) {
      const wanted = hashRecoveryCode(recoveryCode);
      const match = (user.mfa_recovery_codes || []).find(
        (entry) => !entry.used_at && timingSafeMatch(entry.hash, wanted)
      );
      if (match) {
        match.used_at = new Date();
        verified = true;
      }
    } else {
      const step = verifyTotpStep(secret, String(code).trim());
      if (step !== null && step > Number(user.mfa_last_step || 0)) {
        user.mfa_last_step = step;
        verified = true;
      }
    }

    if (!verified) {
      await recordFailure(user, req, 'bad_mfa');
      return res.status(401).json({ message: 'Invalid authentication code' });
    }

    await ensureOrganisationActive(user);
    clearFailures(user);
    user.last_login = new Date();
    const device = deviceInfo(req);
    user.last_login_ip = device.ip;
    user.last_login_user_agent = device.userAgent;
    user.otp_hash = null;
    user.otp_expires_at = null;

    const session = await issueSession(user, req, Boolean(decoded.remember));
    await writeAudit({
      req,
      action: 'auth.login.success',
      entityType: 'User',
      entityId: user._id,
      meta: { method: recoveryCode ? 'mfa_recovery' : 'mfa_totp' },
    });
    return res.status(200).json(session);
  } catch (error) {
    if (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: 'Challenge expired, sign in again' });
    }
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error('[auth] MFA verify error:', error.message);
    return res.status(500).json({ message: 'Could not verify code' });
  }
};

// @desc    Begin mandatory MFA enrolment
// @route   POST /api/auth/mfa/setup
// @access  First factor (short-lived setup token)
const setupMfa = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('+mfa_secret');
    if (!user) return res.status(404).json({ message: 'Account not found' });
    if (user.mfa_enabled) return res.status(409).json({ message: 'Authenticator is already enabled' });

    let secret = decryptSecret(user.mfa_secret);
    if (!secret) {
      secret = generateSecret();
      user.mfa_secret = encryptSecret(secret);
      await user.save();
    }

    await writeAudit({
      req,
      action: 'auth.mfa.setup_started',
      entityType: 'User',
      entityId: user._id,
    });

    return res.json({
      secret,
      otpauth_uri: otpauthUri({ secret, label: user.email }),
      issuer: 'MEDMS',
      account: user.email,
      mfa_enabled: false,
    });
  } catch (error) {
    console.error('[auth] MFA setup error:', error.message);
    return res.status(500).json({ message: 'Could not start MFA setup' });
  }
};

// @desc    Confirm mandatory MFA enrolment and open the first session
// @route   POST /api/auth/mfa/enable
// @access  First factor (short-lived setup token)
const enableMfa = async (req, res) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ message: 'Authenticator code is required' });

  try {
    const user = await User.findById(req.user._id).select('+mfa_secret +mfa_recovery_codes +sessions');
    if (!user) return res.status(404).json({ message: 'Account not found' });
    if (user.mfa_enabled) return res.status(409).json({ message: 'Authenticator is already enabled' });
    if (Number(req.auth?.tv) !== Number(user.token_version || 0)) {
      return res.status(401).json({ message: 'Setup expired, sign in again' });
    }

    const secret = decryptSecret(user.mfa_secret);
    if (!secret) return res.status(400).json({ message: 'Start authenticator setup first' });

    const step = verifyTotpStep(secret, String(code).trim());
    if (step === null) {
      await recordFailure(user, req, 'bad_mfa_setup');
      return res.status(400).json({ message: 'Invalid authenticator code' });
    }

    const recoveryCodes = generateRecoveryCodes();
    user.mfa_enabled = true;
    user.mfa_enrolled_at = new Date();
    user.mfa_last_step = step;
    user.mfa_recovery_codes = recoveryCodes.map((recoveryCode) => ({
      hash: hashRecoveryCode(recoveryCode),
      used_at: null,
      created_at: new Date(),
    }));
    user.token_version = (user.token_version || 0) + 1;
    user.sessions = [];
    clearFailures(user);
    user.last_login = new Date();
    const device = deviceInfo(req);
    user.last_login_ip = device.ip;
    user.last_login_user_agent = device.userAgent;

    const session = await issueSession(user, req, Boolean(req.auth?.remember));
    await writeAudit({
      req,
      action: 'auth.mfa.enabled',
      entityType: 'User',
      entityId: user._id,
    });

    return res.status(200).json({ ...session, recovery_codes: recoveryCodes });
  } catch (error) {
    console.error('[auth] MFA enable error:', error.message);
    return res.status(500).json({ message: 'Could not enable MFA' });
  }
};

// @desc    Rotate a refresh token and issue a new access token
// @route   POST /api/auth/refresh
// @access  Public (requires a valid refresh token)
const refreshToken = async (req, res) => {
  const token = req.body?.refresh_token;
  if (!token) return res.status(401).json({ message: 'Session expired, sign in again' });

  try {
    const decoded = jwt.verify(token, jwtSecret());
    if (decoded.typ !== 'refresh' || !decoded.sid) throw new Error('wrong token type');

    const user = await User.findById(decoded.user_id).select('+sessions');
    if (!user || user.status !== 'active') {
      return res.status(401).json({ message: 'Account unavailable' });
    }
    if (Number(decoded.tv) !== Number(user.token_version || 0)) {
      return res.status(401).json({ message: 'Session expired, sign in again' });
    }

    const sidHash = hash(decoded.sid);
    const session = (user.sessions || []).find((item) => timingSafeMatch(item.sid_hash, sidHash));
    if (!session || session.revoked_at || new Date(session.expires_at).getTime() <= Date.now()) {
      return res.status(401).json({ message: 'Session expired, sign in again' });
    }
    if (!timingSafeMatch(session.refresh_hash, hash(token))) {
      // Reuse of a rotated token means the token was copied. Revoke everything.
      user.sessions.forEach((item) => {
        item.revoked_at = item.revoked_at || new Date();
      });
      await user.save();
      await writeAudit({
        req,
        action: 'auth.refresh.reuse_detected',
        entityType: 'User',
        entityId: user._id,
      });
      return res.status(401).json({ message: 'Session expired, sign in again' });
    }

    const remember = new Date(session.expires_at).getTime() - new Date(session.created_at).getTime() >
      REFRESH_DAYS * 24 * 60 * 60 * 1000;
    const nextRefresh = refreshTokenFor(user, decoded.sid, remember);
    const days = remember ? REMEMBER_DAYS : REFRESH_DAYS;
    const device = deviceInfo(req);

    session.refresh_hash = hash(nextRefresh);
    session.last_used_at = new Date();
    session.expires_at = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    session.ip = device.ip || session.ip;
    session.user_agent = device.userAgent || session.user_agent;
    await user.save();

    await writeAudit({ req, action: 'auth.refresh', entityType: 'User', entityId: user._id });
    return res.status(200).json({
      success: true,
      token: accessToken(user, decoded.sid),
      refresh_token: nextRefresh,
      user: publicUser(user),
    });
  } catch (error) {
    if (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: 'Session expired, sign in again' });
    }
    console.error('[auth] refresh error:', error.message);
    return res.status(401).json({ message: 'Session expired, sign in again' });
  }
};

// @desc    Change the signed-in user's password (clears first-login flag)
// @route   PUT /api/auth/password
// @access  Private
const changePassword = async (req, res) => {
  const { current_password: currentPassword, new_password: newPassword } = req.body;
  const policy = validatePassword(newPassword, { email: req.user.email });
  if (!policy.valid) return res.status(400).json({ message: policy.message });

  try {
    const user = await User.findById(req.user._id).select('+sessions');
    if (!user) return res.status(404).json({ message: 'Account not found' });

    if (user.password_hash) {
      if (!currentPassword) return res.status(400).json({ message: 'Current password is required' });
      const matches = await user.matchPassword(String(currentPassword));
      if (!matches) {
        await writeAudit({
          req,
          action: 'auth.password_change.failed',
          entityType: 'User',
          entityId: user._id,
        });
        await recordFailure(user, req, 'bad_current_password');
        return res.status(400).json({ message: 'Current password is incorrect' });
      }
    }

    if (currentPassword && String(currentPassword) === String(newPassword)) {
      return res.status(400).json({ message: 'Choose a password different from the current one' });
    }

    const salt = await bcrypt.genSalt(12);
    user.password_hash = await bcrypt.hash(String(newPassword), salt);
    user.must_change_password = false;
    user.token_version = (user.token_version || 0) + 1;
    user.sessions = [];
    clearFailures(user);
    await user.save();

    const session = await issueSession(user, req, false);
    await writeAudit({
      req,
      action: 'auth.password_change',
      entityType: 'User',
      entityId: user._id,
    });

    return res.json({ ...session, message: 'Password updated' });
  } catch (error) {
    console.error('[auth] change password failed:', error.message);
    return res.status(500).json({ message: 'Could not update password' });
  }
};

// @desc    List active sessions for the signed-in user
// @route   GET /api/auth/sessions
// @access  Private
const listSessions = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('+sessions');
    const currentSidHash = req.auth?.sid ? hash(req.auth.sid) : null;
    const sessions = (user?.sessions || [])
      .filter((session) => !session.revoked_at && new Date(session.expires_at).getTime() > Date.now())
      .map((session) => ({
        id: session._id,
        created_at: session.created_at,
        last_used_at: session.last_used_at,
        expires_at: session.expires_at,
        ip: session.ip,
        user_agent: session.user_agent,
        current: currentSidHash ? timingSafeMatch(session.sid_hash, currentSidHash) : false,
      }))
      .sort((a, b) => new Date(b.last_used_at).getTime() - new Date(a.last_used_at).getTime());

    return res.json({ sessions });
  } catch (error) {
    return res.status(500).json({ message: 'Could not load sessions' });
  }
};

// @desc    Revoke one session
// @route   DELETE /api/auth/sessions/:id
// @access  Private
const revokeSession = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('+sessions');
    const session = (user?.sessions || []).id(req.params.id);
    if (!session) return res.status(404).json({ message: 'Session not found' });
    session.revoked_at = new Date();
    await user.save();
    await writeAudit({
      req,
      action: 'auth.session.revoked',
      entityType: 'User',
      entityId: user._id,
      meta: { session_id: String(session._id) },
    });
    return res.json({ message: 'Session revoked' });
  } catch (error) {
    return res.status(500).json({ message: 'Could not revoke session' });
  }
};

// @desc    Revoke all sessions for the current user
// @route   POST /api/auth/logout-all
// @access  Private
const logoutAll = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('+sessions');
    user.token_version = (user.token_version || 0) + 1;
    user.sessions = [];
    await user.save();
    await writeAudit({ req, action: 'auth.logout_all', entityType: 'User', entityId: user._id });
    return res.json({ message: 'All sessions revoked' });
  } catch (error) {
    return res.status(500).json({ message: 'Could not revoke sessions' });
  }
};

// @desc    Revoke the current refresh session
// @route   POST /api/auth/logout
// @access  Public (requires refresh token)
const logout = async (req, res) => {
  const token = req.body?.refresh_token;
  if (!token) return res.status(200).json({ message: 'Signed out' });

  try {
    const decoded = jwt.verify(token, jwtSecret());
    if (decoded.typ !== 'refresh' || !decoded.sid) return res.status(200).json({ message: 'Signed out' });
    const user = await User.findById(decoded.user_id).select('+sessions');
    if (user) {
      const sidHash = hash(decoded.sid);
      const session = (user.sessions || []).find((item) => timingSafeMatch(item.sid_hash, sidHash));
      if (session) {
        session.revoked_at = new Date();
        await user.save();
      }
      await writeAudit({ req, action: 'auth.logout', entityType: 'User', entityId: user._id });
    }
  } catch (_error) {
    // Logout is idempotent and must not reveal token validity.
  }
  return res.status(200).json({ message: 'Signed out' });
};

module.exports = {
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
};
