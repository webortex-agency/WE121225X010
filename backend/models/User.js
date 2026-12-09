const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { tenantPlugin } = require('../utils/tenantPlugin');

const UserSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    match: [/.+\@.+\..+/, 'Please fill a valid email address'],
  },
  password_hash: {
    type: String,
    // Exhibitors authenticate with a one-time code, so a password is optional.
    required: false,
  },
  role: {
    type: String,
    enum: ['admin', 'manager', 'producer', 'exhibitor', 'founder'],
    required: true,
  },
  name: {
    type: String,
    required: true,
  },
  assigned_movie_id: {
    type: String, // Corresponds to MOV-2025-001
  },
  exhibitor_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Exhibitor',
  },
  phone: {
    type: String,
    default: null,
  },
  status: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'active',
  },
  // MFA (admin / manager / producer)
  mfa_enabled: { type: Boolean, default: false },
  mfa_secret: { type: String, default: null },
  // One-time codes for exhibitor login (hashed at rest)
  otp_hash: { type: String, default: null },
  otp_expires_at: { type: Date, default: null },
  // Bumping this invalidates all existing JWTs for the user.
  token_version: { type: Number, default: 0 },
  // Set for accounts created by founder onboarding; cleared after a password
  // change so the UI can force the first reset.
  must_change_password: { type: Boolean, default: false },
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  last_login: {
    type: Date,
  },
  preferences: {
    language: { type: String, default: 'en' },
    timezone: { type: String, default: 'IST' },
    notifications: { type: Boolean, default: true },
  },
}, { timestamps: true });

// Uniqueness is per tenant. Founder has no organisation.
UserSchema.index({ organisation_id: 1, email: 1 });
UserSchema.index({ organisation_id: 1, phone: 1 });

// Avoid selecting the MFA secret by default.
UserSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password_hash;
    delete ret.mfa_secret;
    delete ret.otp_hash;
    return ret;
  },
});

// Match user entered password to hashed password in database
UserSchema.methods.matchPassword = async function (enteredPassword) {
  if (!this.password_hash) return false;
  return bcrypt.compare(enteredPassword, this.password_hash);
};

UserSchema.plugin(tenantPlugin);

module.exports = mongoose.models.User || mongoose.model('User', UserSchema);
