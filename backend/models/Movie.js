const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenantPlugin');

const MovieSchema = new mongoose.Schema({
  movie_id: {
    type: String,
    required: true,
    trim: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
  },
  release_date: {
    type: Date,
    required: true,
  },
  genre: {
    type: String,
    trim: true,
  },
  description: {
    type: String,
    trim: true,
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
  // Legacy default only. Real terms live in Agreement.
  revenue_sharing: {
    distributor_percent: { type: Number, default: 60 },
    exhibitor_percent: { type: Number, default: 40 },
  },
  budget: { type: Number, default: 0 },
  language: { type: String, default: 'Hindi' },
  duration: { type: Number, min: 1, max: 600, default: 150 },
  poster_url: { type: String, default: null },
  is_demo: { type: Boolean, default: false },
}, { timestamps: true });

// Codes are unique inside a tenant, not globally.
MovieSchema.index({ organisation_id: 1, movie_id: 1 }, { unique: true });
MovieSchema.plugin(tenantPlugin);

module.exports = mongoose.models.Movie || mongoose.model('Movie', MovieSchema);
