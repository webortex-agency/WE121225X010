const { getOrganisationId, isBypassed } = require('./tenantContext');

/**
 * Pure helper: return a filter that is scoped to the current tenant.
 * Exported so it can be unit-tested without a database.
 */
const scopeFilter = (filter = {}, organisationId) => {
  if (!organisationId) return { ...filter };
  if (Object.prototype.hasOwnProperty.call(filter, 'organisation_id')) return filter;
  return { ...filter, organisation_id: organisationId };
};

/**
 * Mongoose plugin: adds organisation_id and enforces tenant scoping on
 * reads, writes, updates, deletes and aggregations.
 *
 * - If there is no tenant context (seeders, migration, tests) the plugin is a
 *   no-op so scripts can act across tenants deliberately.
 * - Founder requests run with bypass: true.
 */
function tenantPlugin(schema) {
  if (!schema.path('organisation_id')) {
    schema.add({
      organisation_id: {
        type: require('mongoose').Schema.Types.ObjectId,
        ref: 'Organisation',
        index: true,
      },
    });
  }

  const injectFilter = function () {
    const orgId = getOrganisationId();
    if (!orgId) return;
    const current = this.getFilter ? this.getFilter() : {};
    if (current && current.organisation_id !== undefined) return;
    this.where({ organisation_id: orgId });
  };

  const queryHooks = [
    'find',
    'findOne',
    'count',
    'countDocuments',
    'estimatedDocumentCount',
    'distinct',
    'updateOne',
    'updateMany',
    'findOneAndUpdate',
    'replaceOne',
    'deleteOne',
    'deleteMany',
    'findOneAndDelete',
    'findOneAndReplace',
  ];
  queryHooks.forEach((hook) => schema.pre(hook, injectFilter));

  schema.pre('aggregate', function () {
    const orgId = getOrganisationId();
    if (!orgId) return;
    this.pipeline().unshift({ $match: { organisation_id: orgId } });
  });

  schema.pre('save', function () {
    const orgId = getOrganisationId();
    if (orgId && !this.organisation_id) this.organisation_id = orgId;
  });

  schema.pre('insertMany', function () {
    const orgId = getOrganisationId();
    if (!orgId) return;
    // Mongoose passes (next, docs) to insertMany middleware.
    const docs = arguments.length > 1 ? arguments[1] : arguments[0];
    if (Array.isArray(docs)) {
      docs.forEach((doc) => {
        if (!doc.organisation_id) doc.organisation_id = orgId;
      });
    }
  });

  schema.statics.scopeFilter = function (filter = {}) {
    return scopeFilter(filter, getOrganisationId());
  };

  schema.statics.currentOrganisationId = function () {
    return getOrganisationId();
  };
}

module.exports = { tenantPlugin, scopeFilter, isBypassed };
