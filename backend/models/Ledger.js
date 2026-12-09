const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenantPlugin');

const LedgerSchema = new mongoose.Schema({
  ledger_name: {
    type: String,
    required: true,
  },
  ledger_type: {
    type: String,
    enum: ['theater', 'producer', 'bank', 'expense'],
    required: true,
  },
  associated_entity_id: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
  },
  associated_entity_name: {
    type: String,
    required: true,
  },
  starting_balance: {
    type: Number,
    default: 0,
  },
  starting_date: {
    type: Date,
  },
  current_balance: {
    type: Number,
    default: 0,
  },
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  last_entry_date: {
    type: Date,
  },
}, { timestamps: true });

LedgerSchema.index({ organisation_id: 1, associated_entity_id: 1, ledger_type: 1 });
LedgerSchema.plugin(tenantPlugin);

module.exports = mongoose.models.Ledger || mongoose.model('Ledger', LedgerSchema);
