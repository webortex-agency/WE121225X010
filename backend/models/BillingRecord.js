const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenantPlugin');

/**
 * One billing record per tenant + movie, produced after the run ends.
 * Rejected entries never contribute to `approved_tickets`.
 */
const BillingRecordSchema = new mongoose.Schema(
  {
    movie_id: { type: String, required: true, index: true },
    movie_title: { type: String, default: null },
    approved_tickets: { type: Number, default: 0 },
    fee_per_ticket: { type: Number, required: true },
    raw_fee: { type: Number, default: 0 },
    cap_applied: { type: Boolean, default: false },
    minimum_applied: { type: Boolean, default: false },
    final_fee: { type: Number, default: 0 },
    run_ended_at: { type: Date, default: null },
    run_ended_reason: { type: String, enum: ['theatre_closed', 'idle_timeout', 'manual'], default: null },
    status: { type: String, enum: ['accruing', 'invoiced', 'paid'], default: 'accruing' },
    invoice_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null },
    journey: [
      {
        at: { type: Date, default: Date.now },
        event: String,
        detail: mongoose.Schema.Types.Mixed,
        _id: false,
      },
    ],
  },
  { timestamps: true }
);

BillingRecordSchema.index({ organisation_id: 1, movie_id: 1 }, { unique: true });
BillingRecordSchema.plugin(tenantPlugin);

module.exports = mongoose.model('BillingRecord', BillingRecordSchema);
