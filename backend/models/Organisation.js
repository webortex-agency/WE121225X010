const mongoose = require('mongoose');

const BillingConfigSchema = new mongoose.Schema(
  {
    fee_per_ticket: { type: Number, default: Number(process.env.PLATFORM_FEE_PER_TICKET) || 0.49 },
    cap_enabled: { type: Boolean, default: false },
    cap_per_movie: { type: Number, default: 199999 },
    minimum_fee_enabled: { type: Boolean, default: false },
    minimum_fee_per_release: { type: Number, default: 0 },
    run_ended_idle_days: { type: Number, default: 7 },
  },
  { _id: false }
);

const OrganisationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]+$/, 'Slug may contain lowercase letters, numbers and hyphens only'],
    },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    gstin: { type: String, default: null },
    is_demo: { type: Boolean, default: false },
    billing_config: { type: BillingConfigSchema, default: () => ({}) },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Organisation', OrganisationSchema);
