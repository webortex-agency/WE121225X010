const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenantPlugin');

/**
 * GST rate table keyed by ticket-price slab and effective date. The engine
 * resolves the active rule; controllers never hard-code a percentage.
 * Seeded values are placeholders and need CA verification.
 */
const GstRuleSchema = new mongoose.Schema(
  {
    label: { type: String, default: null },
    slab_min: { type: Number, default: 0 },
    slab_max: { type: Number, default: null },
    rate: { type: Number, required: true, min: 0, max: 1 },
    gst_inclusive: { type: Boolean, default: true },
    effective_from: { type: Date, required: true },
    verification_status: {
      type: String,
      enum: ['needs_ca_verification', 'verified'],
      default: 'needs_ca_verification',
    },
  },
  { timestamps: true }
);

GstRuleSchema.index({ organisation_id: 1, slab_min: 1, slab_max: 1, effective_from: -1 });
GstRuleSchema.plugin(tenantPlugin);

module.exports = mongoose.model('GstRule', GstRuleSchema);
