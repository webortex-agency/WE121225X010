const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenantPlugin');

const ExhibitorSchema = new mongoose.Schema({
  exhibitor_id: {
    type: String,
    required: true,
    trim: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
  },
  theater_location: {
    type: String,
    required: true,
  },
  contact: {
    type: String,
    required: true,
  },
  email: {
    type: String,
    required: true,
  },
  gst_number: {
    type: String,
    default: null,
  },
  seat_capacity: {
    type: Number,
    default: null,
  },
  price_slabs: {
    min: { type: Number, default: null },
    max: { type: Number, default: null },
  },
  login_credentials: {
    email: { type: String, default: null },
    password_hash: { type: String, default: null },
    created_date: { type: Date, default: Date.now },
    last_login: { type: Date },
  },
  status: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'active',
  },
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  is_demo: { type: Boolean, default: false },
}, { timestamps: true });

// Theatre names/emails are unique inside a tenant, not globally.
ExhibitorSchema.index({ organisation_id: 1, exhibitor_id: 1 }, { unique: true });
ExhibitorSchema.index({ organisation_id: 1, name: 1 });
ExhibitorSchema.index({ organisation_id: 1, email: 1 });
ExhibitorSchema.plugin(tenantPlugin);

module.exports = mongoose.models.Exhibitor || mongoose.model('Exhibitor', ExhibitorSchema);
