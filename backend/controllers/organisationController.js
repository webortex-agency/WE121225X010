const Organisation = require('../models/Organisation');
const { writeAudit } = require('../utils/audit');

const editableConfig = (input = {}) => {
  const out = {};
  if (input.fee_per_ticket !== undefined) out.fee_per_ticket = Math.max(0, Number(input.fee_per_ticket));
  if (input.cap_enabled !== undefined) out.cap_enabled = Boolean(input.cap_enabled);
  if (input.cap_per_movie !== undefined) out.cap_per_movie = Math.max(0, Number(input.cap_per_movie));
  if (input.minimum_fee_enabled !== undefined) out.minimum_fee_enabled = Boolean(input.minimum_fee_enabled);
  if (input.minimum_fee_per_release !== undefined) out.minimum_fee_per_release = Math.max(0, Number(input.minimum_fee_per_release));
  if (input.run_ended_idle_days !== undefined) out.run_ended_idle_days = Math.min(90, Math.max(1, Number(input.run_ended_idle_days)));
  return out;
};

// @desc    Current tenant's settings
// @route   GET /api/organisations/me
// @access  Private (Admin, Manager)
const getMyOrganisation = async (req, res) => {
  try {
    const org = await Organisation.findById(req.user.organisation_id).lean();
    if (!org) return res.status(404).json({ message: 'Organisation not found' });
    return res.json({ organisation: org });
  } catch (error) {
    return res.status(500).json({ message: 'Could not load organisation' });
  }
};

// @desc    Update billing/GST settings for the current tenant
// @route   PUT /api/organisations/me
// @access  Private (Admin)
const updateMyOrganisation = async (req, res) => {
  try {
    const org = await Organisation.findById(req.user.organisation_id);
    if (!org) return res.status(404).json({ message: 'Organisation not found' });

    if (typeof req.body.gstin === 'string') org.gstin = req.body.gstin.trim() || null;
    if (req.body.billing_config) {
      org.billing_config = { ...org.billing_config.toObject(), ...editableConfig(req.body.billing_config) };
    }
    await org.save();

    await writeAudit({ req, action: 'organisation.update', entityType: 'Organisation', entityId: org._id, after: org.toObject() });
    return res.json({ organisation: org });
  } catch (error) {
    return res.status(500).json({ message: 'Could not update organisation' });
  }
};

// @desc    Create a tenant (Founder only)
// @route   POST /api/organisations
// @access  Private (Founder)
const createOrganisation = async (req, res) => {
  const { name, slug, gstin, is_demo } = req.body;
  if (!name || !slug) return res.status(400).json({ message: 'name and slug are required' });
  try {
    const exists = await Organisation.findOne({ slug: String(slug).toLowerCase() });
    if (exists) return res.status(400).json({ message: 'That slug is already in use' });
    const org = await Organisation.create({
      name,
      slug: String(slug).toLowerCase(),
      gstin: gstin || null,
      is_demo: Boolean(is_demo),
    });
    await writeAudit({ req, action: 'organisation.create', entityType: 'Organisation', entityId: org._id, after: org.toObject() });
    return res.status(201).json({ organisation: org });
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Could not create organisation' });
  }
};

module.exports = { getMyOrganisation, updateMyOrganisation, createOrganisation };
