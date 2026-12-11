const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenantPlugin');

const ExhibitorScheduleSchema = new mongoose.Schema(
  {
    exhibitor_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Exhibitor',
      required: true,
      index: true,
    },
    date: { type: Date, required: true, index: true },
    show_number: { type: Number, required: true, min: 1, max: 6 },
    movie_id: { type: String, required: true, trim: true },
    movie_title: { type: String, trim: true },
    movie_genre: { type: String, trim: true },
    movie_language: { type: String, trim: true },
    movie_duration: { type: Number, min: 1, max: 600 },
    poster_url: { type: String, trim: true, default: null },
    show_time: { type: String, trim: true },
    total_seats: { type: Number, min: 0, default: null },
    occupied_seats: { type: Number, min: 0, default: null },
    ticket_price: { type: Number, min: 0, default: null },
    gross_collection: { type: Number, min: 0, default: 0 },
    ac_charge: { type: Number, min: 0, default: 0 },
    net_collection: { type: Number, default: 0 },
    notes: { type: String, maxlength: 1000, default: '' },
    status: {
      type: String,
      enum: ['draft', 'submitted', 'approved', 'rejected'],
      default: 'draft',
    },
  },
  { timestamps: true }
);

ExhibitorScheduleSchema.index(
  { organisation_id: 1, exhibitor_id: 1, date: 1, show_number: 1 },
  { unique: true }
);

ExhibitorScheduleSchema.plugin(tenantPlugin);

module.exports =
  mongoose.models.ExhibitorSchedule ||
  mongoose.model('ExhibitorSchedule', ExhibitorScheduleSchema);
