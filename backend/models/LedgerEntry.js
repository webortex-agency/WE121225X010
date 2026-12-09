const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenantPlugin');

/**
 * Append-only ledger postings. Once written, an entry is never edited; a
 * correction is a new posting that references the original.
 */
const LedgerEntrySchema = new mongoose.Schema({
  ledger_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Ledger',
    required: true,
  },
  date: {
    type: Date,
    required: true,
  },
  particulars: {
    type: String,
    required: true,
  },
  debit: {
    type: Number,
    default: 0,
  },
  credit: {
    type: Number,
    default: 0,
  },
  balance: {
    type: Number,
    required: true,
  },
  transaction_type: {
    type: String,
    enum: ['collection', 'payment', 'adjustment', 'opening'],
    required: true,
  },
  source_id: {
    type: mongoose.Schema.Types.ObjectId,
  },
  related_movie: {
    type: String,
  },
  related_theater: {
    type: String,
  },
  notes: {
    type: String,
  },
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  is_reconciled: {
    type: Boolean,
    default: false,
  },
}, { timestamps: true });

LedgerEntrySchema.index({ organisation_id: 1, ledger_id: 1, date: 1 });
LedgerEntrySchema.plugin(tenantPlugin);

module.exports = mongoose.models.LedgerEntry || mongoose.model('LedgerEntry', LedgerEntrySchema);
