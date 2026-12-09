const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenantPlugin');

const WeekTermSchema = new mongoose.Schema(
  {
    from_week: { type: Number, required: true },
    exhibitor_percent: { type: Number },
    distributor_percent: { type: Number },
    producer_share_percent_of_distributor: { type: Number },
    fixed_hire: { type: Number },
    mg_amount: { type: Number },
  },
  { _id: false }
);

/**
 * Configurable deal terms per movie/theatre. Nothing here is hard-coded in
 * controllers; the calculation engine reads a snapshot of this document and
 * records the version it used. Rates need CA verification before production.
 */
const AgreementSchema = new mongoose.Schema(
  {
    movie_id: { type: String, required: true, index: true },
    theatre_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Exhibitor', required: true, index: true },
    type: {
      type: String,
      enum: ['percentage', 'fixed', 'mg', 'combination'],
      default: 'percentage',
    },
    exhibitor_percent: { type: Number, default: 40 },
    distributor_percent: { type: Number, default: 60 },
    producer_share_percent_of_distributor: { type: Number, default: 0 },
    fixed_hire: { type: Number, default: 0 },
    mg_amount: { type: Number, default: 0 },
    week_terms: { type: [WeekTermSchema], default: [] },
    gst_rule_id: { type: mongoose.Schema.Types.ObjectId, ref: 'GstRule', default: null },
    effective_from: { type: Date, default: Date.now },
    version: { type: Number, default: 1 },
    notes: { type: String, default: null },
    verification_status: {
      type: String,
      enum: ['needs_ca_verification', 'verified'],
      default: 'needs_ca_verification',
    },
  },
  { timestamps: true }
);

AgreementSchema.index({ organisation_id: 1, movie_id: 1, theatre_id: 1, version: -1 });
AgreementSchema.plugin(tenantPlugin);

module.exports = mongoose.model('Agreement', AgreementSchema);
