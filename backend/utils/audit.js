const AuditLog = require('../models/AuditLog');

/**
 * Best-effort audit write. Auditing must never break a business transaction,
 * so failures are logged and swallowed.
 */
const writeAudit = async ({ req, organisationId, actor, action, entityType, entityId, before, after, meta }) => {
  try {
    await AuditLog.create({
      organisation_id: organisationId || req?.user?.organisation_id || null,
      actor_id: actor?._id || req?.user?._id || null,
      actor_role: actor?.role || req?.user?.role || null,
      action,
      entity_type: entityType || null,
      entity_id: entityId ? String(entityId) : null,
      before: before === undefined ? null : before,
      after: after === undefined ? null : after,
      ip: req?.ip || req?.headers?.['x-forwarded-for'] || null,
      user_agent: req?.headers?.['user-agent'] || null,
      meta: meta || null,
    });
  } catch (err) {
    console.error('[audit] failed to write entry:', err.message);
  }
};

module.exports = { writeAudit };
