const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenantPlugin');

const InvoiceSchema = new mongoose.Schema(
  {
    invoice_number: { type: String, required: true, index: true },
    issued_at: { type: Date, default: Date.now },
    period_from: { type: Date, default: null },
    period_to: { type: Date, default: null },
    line_items: [
      {
        movie_id: String,
        movie_title: String,
        approved_tickets: Number,
        fee_per_ticket: Number,
        amount: Number,
        _id: false,
      },
    ],
    subtotal: { type: Number, default: 0 },
    gst_rate: { type: Number, default: 0 },
    gst_amount: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    platform_gstin: { type: String, default: null },
    gstin_configured: { type: Boolean, default: false },
    status: { type: String, enum: ['draft', 'issued', 'paid'], default: 'draft' },
  },
  { timestamps: true }
);

InvoiceSchema.index({ organisation_id: 1, invoice_number: 1 }, { unique: true });
InvoiceSchema.plugin(tenantPlugin);

module.exports = mongoose.model('Invoice', InvoiceSchema);
