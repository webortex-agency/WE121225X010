const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { validatePassword } = require('../utils/passwordPolicy');
const { generateTempPassword } = require('../utils/credentials');
const { writeAudit } = require('../utils/audit');

const SAFE_USER_FIELDS = '-password_hash -mfa_secret -mfa_recovery_codes -sessions -otp_hash';
const TENANT_ROLES = ['admin', 'manager', 'producer', 'exhibitor'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// @desc    Get all users (admin)
// @route   GET /api/users
// @access  Private (Admin)
const getUsers = async (req, res) => {
  try {
    const { role, status } = req.query;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const query = {};
    if (role) query.role = role;
    if (status) query.status = status;

    const skip = (page - 1) * limit;
    const total = await User.countDocuments(query);
    const users = await User.find(query)
      .select(SAFE_USER_FIELDS)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    return res.json({ users, total, page, pages: Math.ceil(total / limit) });
  } catch (_error) {
    return res.status(500).json({ message: 'Could not load users' });
  }
};

// @desc    Get single user
// @route   GET /api/users/:id
// @access  Private (Admin)
const getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select(SAFE_USER_FIELDS);
    if (!user) return res.status(404).json({ message: 'User not found' });
    return res.json(user);
  } catch (_error) {
    return res.status(500).json({ message: 'Could not load user' });
  }
};

// @desc    Create a new user (admin)
// @route   POST /api/users
// @access  Private (Admin)
const createUser = async (req, res) => {
  const { name, email, password, role, assigned_movie_id, exhibitor_id } = req.body;

  if (!name || !email || !role) {
    return res.status(400).json({ message: 'name, email and role are required' });
  }
  if (!EMAIL_RE.test(String(email))) return res.status(400).json({ message: 'Enter a valid email address' });
  if (!TENANT_ROLES.includes(role)) {
    return res.status(403).json({ message: 'This role cannot be created from a tenant' });
  }
  if ((role === 'manager' || role === 'producer') && !assigned_movie_id) {
    return res.status(400).json({ message: 'A movie assignment is required for this role' });
  }
  if (role === 'exhibitor' && !exhibitor_id) {
    return res.status(400).json({ message: 'An exhibitor profile is required for this role' });
  }
  if (role !== 'exhibitor' || password) {
    const policy = validatePassword(password, { email });
    if (!policy.valid) return res.status(400).json({ message: policy.message });
  }

  try {
    const exists = await User.findOne({ email: String(email).toLowerCase() });
    if (exists) return res.status(400).json({ message: 'User with this email already exists in this organisation' });

    const salt = await bcrypt.genSalt(12);
    const password_hash = password ? await bcrypt.hash(password, salt) : undefined;

    const user = await User.create({
      name: String(name).trim().slice(0, 120),
      email: String(email).toLowerCase(),
      password_hash,
      role,
      assigned_movie_id: role === 'manager' || role === 'producer' ? assigned_movie_id : undefined,
      exhibitor_id: role === 'exhibitor' ? exhibitor_id : undefined,
      organisation_id: req.user.organisation_id,
      created_by: req.user._id,
      must_change_password: true,
    });

    await writeAudit({
      req,
      action: 'user.create',
      entityType: 'User',
      entityId: user._id,
      after: { email: user.email, role: user.role, status: user.status },
    });

    return res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      assigned_movie_id: user.assigned_movie_id,
      status: user.status,
      createdAt: user.createdAt,
    });
  } catch (error) {
    console.error('[users] create error:', error.message);
    return res.status(500).json({ message: 'Could not create user' });
  }
};

// @desc    Update user (admin)
// @route   PUT /api/users/:id
// @access  Private (Admin)
const updateUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const { name, email, role, assigned_movie_id, exhibitor_id, status } = req.body;
    const isSelf = String(user._id) === String(req.user._id);

    if (role && !TENANT_ROLES.includes(role)) {
      return res.status(403).json({ message: 'This role cannot be assigned from a tenant' });
    }
    if (isSelf && role && role !== user.role) {
      return res.status(400).json({ message: 'You cannot change your own role' });
    }
    if (isSelf && status && status !== 'active') {
      return res.status(400).json({ message: 'You cannot deactivate your own account' });
    }
    if (email && !EMAIL_RE.test(String(email))) {
      return res.status(400).json({ message: 'Enter a valid email address' });
    }
    if (email && String(email).toLowerCase() !== user.email) {
      const exists = await User.findOne({ email: String(email).toLowerCase(), _id: { $ne: user._id } });
      if (exists) return res.status(400).json({ message: 'Email already in use by another account' });
    }
    if ((role || user.role) === 'manager' || (role || user.role) === 'producer') {
      if (!(assigned_movie_id !== undefined ? assigned_movie_id : user.assigned_movie_id)) {
        return res.status(400).json({ message: 'A movie assignment is required for this role' });
      }
    }

    const before = { role: user.role, status: user.status, email: user.email };
    if (name) user.name = String(name).trim().slice(0, 120);
    if (email) user.email = String(email).toLowerCase();
    if (role) user.role = role;
    if (assigned_movie_id !== undefined) user.assigned_movie_id = assigned_movie_id;
    if (exhibitor_id !== undefined) user.exhibitor_id = exhibitor_id;
    if (status) user.status = status;

    if (role && role !== before.role) user.token_version = (user.token_version || 0) + 1;
    if (status === 'inactive') {
      user.token_version = (user.token_version || 0) + 1;
      user.sessions = [];
    }

    const updated = await user.save();
    await writeAudit({
      req,
      action: 'user.update',
      entityType: 'User',
      entityId: updated._id,
      before,
      after: { role: updated.role, status: updated.status, email: updated.email },
    });

    return res.json({
      _id: updated._id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      status: updated.status,
      assigned_movie_id: updated.assigned_movie_id,
    });
  } catch (error) {
    console.error('[users] update error:', error.message);
    return res.status(500).json({ message: 'Could not update user' });
  }
};

// @desc    Deactivate/activate user
// @route   PUT /api/users/:id/toggle-status
// @access  Private (Admin)
const toggleUserStatus = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('+sessions');
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (String(user._id) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot change your own account status' });
    }

    user.status = user.status === 'active' ? 'inactive' : 'active';
    if (user.status === 'inactive') {
      user.token_version = (user.token_version || 0) + 1;
      user.sessions = [];
    }
    await user.save();
    await writeAudit({
      req,
      action: 'user.status',
      entityType: 'User',
      entityId: user._id,
      after: { status: user.status },
    });

    return res.json({
      message: `User ${user.status === 'active' ? 'activated' : 'deactivated'}`,
      status: user.status,
    });
  } catch (_error) {
    return res.status(500).json({ message: 'Could not update user status' });
  }
};

// @desc    Reset user password (admin generates a strong temp password)
// @route   PUT /api/users/:id/reset-password
// @access  Private (Admin)
const resetPassword = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('+sessions');
    if (!user) return res.status(404).json({ message: 'User not found' });

    const tempPassword = generateTempPassword();
    const salt = await bcrypt.genSalt(12);
    user.password_hash = await bcrypt.hash(tempPassword, salt);
    user.must_change_password = true;
    user.token_version = (user.token_version || 0) + 1;
    user.sessions = [];
    user.failed_login_attempts = 0;
    user.lock_until = null;
    await user.save();

    await writeAudit({
      req,
      action: 'user.password_reset',
      entityType: 'User',
      entityId: user._id,
    });

    return res.json({ message: 'Password reset successfully', tempPassword });
  } catch (_error) {
    return res.status(500).json({ message: 'Could not reset password' });
  }
};

// @desc    Get current user's own profile
// @route   GET /api/users/me
// @access  Private
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select(SAFE_USER_FIELDS);
    return res.json(user);
  } catch (_error) {
    return res.status(500).json({ message: 'Could not load profile' });
  }
};

// @desc    Update current user's own profile (name, email, preferences)
// @route   PUT /api/users/me
// @access  Private (any authenticated user)
const updateMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const { name, email, preferences } = req.body;

    if (name) user.name = String(name).trim().slice(0, 120);
    if (email) {
      if (!EMAIL_RE.test(String(email))) {
        return res.status(400).json({ message: 'Enter a valid email address' });
      }
      const exists = await User.findOne({ email: String(email).toLowerCase(), _id: { $ne: user._id } });
      if (exists) return res.status(400).json({ message: 'Email already in use by another account' });
      user.email = String(email).toLowerCase();
    }
    if (preferences && typeof preferences === 'object') {
      user.preferences = {
        ...user.preferences,
        language: String(preferences.language || user.preferences.language).slice(0, 10),
        timezone: String(preferences.timezone || user.preferences.timezone).slice(0, 40),
        notifications: Boolean(preferences.notifications),
      };
    }

    const updated = await user.save();
    return res.json({
      _id: updated._id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      preferences: updated.preferences,
    });
  } catch (error) {
    console.error('[users] profile update error:', error.message);
    return res.status(500).json({ message: 'Could not update profile' });
  }
};

module.exports = {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  updateMe,
  toggleUserStatus,
  resetPassword,
  getMe,
};
