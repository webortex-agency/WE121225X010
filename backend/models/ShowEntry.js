const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenantPlugin');

const SHOWS = ['morning', 'matinee', 'first', 'second'];
const STATUSES = ['pending', 'approved', 'rejected', 'adjustment'];

/**
 * Per-show exhibitor entry — the zero-training flow. Exactly three business
 * inputs (movie, ticket price, tickets sold) plus show and date.
 *
 * Approved entries are locked. A correction never edits an approved entry; it
 * creates a new entry with `adjustment_of` pointing at the original.
 */
const ShowEntrySchema = new mongoose.Schema(
  {
    theatre_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Exhibitor', required: true, index: true },
    movie_id: { type: String, required: true, index: true },
    date: { type: Date, required: true, index: true },
    show: { type: String, enum: SHOWS, required: true },
    ticket_price: { type: Number, required: true, min: 0 },
    tickets_sold: { type: Number, required: true, min: 0 },

    gross_amount: { type: Number, default: 0 },
    // For normal entries this equals gross_amount. For a correction it is the
    // signed gross delta (corrected − original) so books never double-count.
    billing_gross_delta: { type: Number, default: null },
    // For normal entries this equals tickets_sold. For a correction it is the
    // signed delta (corrected − original) so billing never double-counts.
    billing_ticket_delta: { type: Number, default: null },

    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    flags: [{ type: String }],
    slip_photo_key: { type: String, default: null },
    rejection_reason: { type: String, default: null },
    correction_reason: { type: String, default: null },
    locked: { type: Boolean, default: false },
    adjustment_of: { type: mongoose.Schema.Types.ObjectId, ref: 'ShowEntry', default: null },
    approved_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approved_at: { type: Date, default: null },
    reviewed_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewed_at: { type: Date, default: null },
    submitted_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    is_demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

ShowEntrySchema.index({ organisation_id: 1, theatre_id: 1, date: 1, show: 1, movie_id: 1 });
ShowEntrySchema.index({ organisation_id: 1, movie_id: 1, status: 1 });

ShowEntrySchema.virtual('ticket_count').get(function () {
  return this.tickets_sold;
});

ShowEntrySchema.pre('save', function () {
  this.gross_amount = Math.round((Number(this.ticket_price) || 0) * (Number(this.tickets_sold) || 0));
  if (this.billing_ticket_delta === null || this.billing_ticket_delta === undefined) {
    this.billing_ticket_delta = Number(this.tickets_sold) || 0;
  }
  if (this.billing_gross_delta === null || this.billing_gross_delta === undefined) {
    this.billing_gross_delta = Number(this.gross_amount) || 0;
  }
});

ShowEntrySchema.plugin(tenantPlugin);

module.exports = mongoose.models.ShowEntry || mongoose.model('ShowEntry', ShowEntrySchema);
