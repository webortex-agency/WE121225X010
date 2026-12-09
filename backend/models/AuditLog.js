const mongoose = require('mongoose');

/**
 * Append-only audit trail. Documents are never updated or deleted; a
 * correction is a new ShowEntry plus a new audit record.
 */
const AuditLogSchema = new mongoose.Schema(
  {
    organisation_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organisation',
      index: true,
      default: null,
    },
    actor_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actor_role: { type: String, default: null },
    action: { type: String, required: true, index: true },
    entity_type: { type: String, default: null },
    entity_id: { type: String, default: null },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    ip: { type: String, default: null },
    user_agent: { type: String, default: null },
    meta: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

const blockMutation = function () {
  throw new Error('Audit log entries are immutable');
};
AuditLogSchema.pre('updateOne', blockMutation);
AuditLogSchema.pre('updateMany', blockMutation);
AuditLogSchema.pre('findOneAndUpdate', blockMutation);
AuditLogSchema.pre('deleteOne', blockMutation);
AuditLogSchema.pre('deleteMany', blockMutation);
AuditLogSchema.pre('findOneAndDelete', blockMutation);

module.exports = mongoose.model('AuditLog', AuditLogSchema);
