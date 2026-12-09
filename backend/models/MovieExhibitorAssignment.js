const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenantPlugin');

const MovieExhibitorAssignmentSchema = new mongoose.Schema({
  movie_id: {
    type: String,
    ref: 'Movie',
    required: true,
  },
  exhibitor_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Exhibitor',
    required: true,
  },
  assigned_date: {
    type: Date,
    default: Date.now,
  },
  status: {
    type: String,
    enum: ['active', 'removed'],
    default: 'active',
  },
  removed_date: {
    type: Date,
  },
  notes: {
    type: String,
  },
}, { timestamps: true });

MovieExhibitorAssignmentSchema.index({ organisation_id: 1, movie_id: 1, exhibitor_id: 1 });
MovieExhibitorAssignmentSchema.plugin(tenantPlugin);

module.exports = mongoose.models.MovieExhibitorAssignment || mongoose.model('MovieExhibitorAssignment', MovieExhibitorAssignmentSchema);
