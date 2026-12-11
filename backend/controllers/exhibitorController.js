const Exhibitor = require('../models/Exhibitor');
const User = require('../models/User');
const Movie = require('../models/Movie');
const bcrypt = require('bcryptjs');
const { generateTempPassword } = require('../utils/credentials');
const { writeAudit } = require('../utils/audit');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// @desc    Create a new exhibitor
// @route   POST /api/exhibitors
// @access  Private (Admin)
const createExhibitor = async (req, res) => {
  const { name, theater_location, contact, email, gst_number, seat_capacity, price_slabs } = req.body;

  // Validation
  if (!name || !name.trim()) {
    return res.status(400).json({ message: 'Name is required' });
  }
  if (!theater_location || !theater_location.trim()) {
    return res.status(400).json({ message: 'Theater location is required' });
  }
  const normalisedEmail = String(email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(normalisedEmail)) {
    return res.status(400).json({ message: 'Enter a valid email address' });
  }
  if (!contact || !String(contact).trim()) {
    return res.status(400).json({ message: 'Contact phone is required for the exhibitor login' });
  }

  let createdExhibitor = null;
  try {
    const exhibitorExists = await Exhibitor.findOne({ $or: [{ email: normalisedEmail }, { name }] });
    if (exhibitorExists) {
      return res.status(400).json({ message: 'Exhibitor with this email or name already exists in this organisation' });
    }
    const loginExists = await User.findOne({ email: normalisedEmail });
    if (loginExists) {
      return res.status(400).json({ message: 'A login already exists for this email address' });
    }

    const count = await Exhibitor.countDocuments();
    const exhibitor_id = `EXH-${(count + 1).toString().padStart(3, '0')}`;

    const tempPassword = generateTempPassword();
    const password_hash = await bcrypt.hash(tempPassword, 12);

    createdExhibitor = await Exhibitor.create({
      exhibitor_id,
      name: String(name).trim().slice(0, 200),
      theater_location: String(theater_location).trim().slice(0, 300),
      contact: String(contact).trim().slice(0, 40),
      email: normalisedEmail,
      gst_number: gst_number ? String(gst_number).trim().slice(0, 20) : null,
      seat_capacity: seat_capacity ? Math.max(0, Number(seat_capacity)) : null,
      price_slabs: {
        min: price_slabs?.min !== null && price_slabs?.min !== undefined ? Math.max(0, Number(price_slabs.min)) : null,
        max: price_slabs?.max !== null && price_slabs?.max !== undefined ? Math.max(0, Number(price_slabs.max)) : null,
      },
      created_by: req.user._id,
      login_credentials: {
        email: normalisedEmail,
        password_hash,
      },
    });

    await User.create({
      name: String(name).trim().slice(0, 120),
      email: normalisedEmail,
      phone: String(contact).trim().slice(0, 40),
      password_hash,
      role: 'exhibitor',
      exhibitor_id: createdExhibitor._id,
      organisation_id: req.user.organisation_id,
      created_by: req.user._id,
      must_change_password: true,
    });

    await writeAudit({
      req,
      action: 'exhibitor.create',
      entityType: 'Exhibitor',
      entityId: createdExhibitor._id,
      after: { name: createdExhibitor.name, email: createdExhibitor.email, status: createdExhibitor.status },
    });

    const response = createdExhibitor.toObject();
    delete response.login_credentials.password_hash;
    return res.status(201).json({
      ...response,
      temp_password: tempPassword,
      temp_email: normalisedEmail,
    });
  } catch (error) {
    if (createdExhibitor?._id) await Exhibitor.findByIdAndDelete(createdExhibitor._id).catch(() => {});
    console.error('[exhibitors] create error:', error.message);
    return res.status(500).json({ message: 'Could not create exhibitor' });
  }
};

// @desc    Get all exhibitors
// @route   GET /api/exhibitors
// @access  Private (Admin)
const getExhibitors = async (req, res) => {
  try {
    const exhibitors = await Exhibitor.find({});
    res.json(exhibitors);
    return;
  } catch (error) {
    res.status(500).json({ message: 'Server Error', error: error.message });
  }
};

// @desc    Update exhibitor details
// @route   PUT /api/exhibitors/:id
// @access  Private (Admin)
const updateExhibitor = async (req, res) => {
  const { name, theater_location, contact, email, status } = req.body;

  try {
    const exhibitor = await Exhibitor.findOne({ $or: [{ _id: req.params.id }, { exhibitor_id: req.params.id }] });

    if (!exhibitor) return res.status(404).json({ message: 'Exhibitor not found' });

    if (name) exhibitor.name = String(name).trim().slice(0, 200);
    if (theater_location) exhibitor.theater_location = String(theater_location).trim().slice(0, 300);
    if (contact) exhibitor.contact = String(contact).trim().slice(0, 40);
    if (email) {
      const normalisedEmail = String(email).trim().toLowerCase();
      if (!EMAIL_RE.test(normalisedEmail)) {
        return res.status(400).json({ message: 'Enter a valid email address' });
      }
      exhibitor.email = normalisedEmail;
    }
    if (status && ['active', 'inactive'].includes(status)) exhibitor.status = status;

    const updatedExhibitor = await exhibitor.save();

    const linkedUser = await User.findOne({ exhibitor_id: exhibitor._id }).select('+sessions');
    if (linkedUser) {
      linkedUser.name = updatedExhibitor.name;
      linkedUser.phone = updatedExhibitor.contact;
      linkedUser.status = updatedExhibitor.status;
      if (updatedExhibitor.status === 'inactive') {
        linkedUser.token_version = (linkedUser.token_version || 0) + 1;
        linkedUser.sessions = [];
      }
      await linkedUser.save();
    }

    await writeAudit({
      req,
      action: 'exhibitor.update',
      entityType: 'Exhibitor',
      entityId: exhibitor._id,
      after: { name: exhibitor.name, email: exhibitor.email, status: exhibitor.status },
    });
    return res.json(updatedExhibitor);
  } catch (error) {
    console.error('[exhibitors] update error:', error.message);
    return res.status(500).json({ message: 'Could not update exhibitor' });
  }
};

// @desc    Soft delete exhibitor
// @route   DELETE /api/exhibitors/:id
// @access  Private (Admin)
const deleteExhibitor = async (req, res) => {
  try {
    const exhibitor = await Exhibitor.findOne({ $or: [{ _id: req.params.id }, { exhibitor_id: req.params.id }] });

    if (!exhibitor) return res.status(404).json({ message: 'Exhibitor not found' });

    exhibitor.status = 'inactive';
    await exhibitor.save();

    const linkedUser = await User.findOne({ exhibitor_id: exhibitor._id }).select('+sessions');
    if (linkedUser) {
      linkedUser.status = 'inactive';
      linkedUser.token_version = (linkedUser.token_version || 0) + 1;
      linkedUser.sessions = [];
      await linkedUser.save();
    }

    await writeAudit({
      req,
      action: 'exhibitor.deactivate',
      entityType: 'Exhibitor',
      entityId: exhibitor._id,
    });
    return res.json({ message: 'Exhibitor deleted successfully' });
  } catch (error) {
    return res.status(500).json({ message: 'Could not delete exhibitor' });
  }
};

// @desc    Get single exhibitor with collections + ledger summary
// @route   GET /api/exhibitors/:id
// @access  Private (Admin)
const getExhibitorById = async (req, res) => {
  try {
    const exhibitor = await Exhibitor.findOne({
      $or: [{ _id: req.params.id }, { exhibitor_id: req.params.id }],
    });
    if (!exhibitor) return res.status(404).json({ message: 'Exhibitor not found' });

    const DailyCollection = require('../models/DailyCollection');
    const Ledger = require('../models/Ledger');
    const MovieExhibitorAssignment = require('../models/MovieExhibitorAssignment');

    const [stats, ledger, assignments] = await Promise.all([
      DailyCollection.aggregate([
        { $match: { exhibitor_id: exhibitor._id } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            approved: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
            pending: { $sum: { $cond: [{ $in: ['$status', ['submitted', 'pending']] }, 1, 0] } },
            rejected: { $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } },
            totalRevenue: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, '$net_collection', 0] } },
          },
        },
      ]),
      Ledger.findOne({ associated_entity_id: exhibitor._id, ledger_type: 'theater' }),
      MovieExhibitorAssignment.find({ exhibitor_id: exhibitor._id, status: 'active' }).select(
        'movie_id assigned_date status'
      ),
    ]);

    const movies = await Movie.find({
      movie_id: { $in: assignments.map((assignment) => assignment.movie_id) },
    }).select('movie_id title release_date genre status poster_url language duration');
    const movieByCode = new Map(movies.map((movie) => [movie.movie_id, movie]));
    const enrichedAssignments = assignments.map((assignment) => {
      const plain = assignment.toObject();
      return { ...plain, movie: movieByCode.get(plain.movie_id) || null };
    });

    res.json({
      exhibitor,
      collectionStats: stats[0] || { total: 0, approved: 0, pending: 0, rejected: 0, totalRevenue: 0 },
      ledger: ledger || null,
      assignments: enrichedAssignments,
    });
  } catch (error) {
    res.status(500).json({ message: 'Server Error', error: error.message });
  }
};

module.exports = { createExhibitor, getExhibitors, updateExhibitor, deleteExhibitor, getExhibitorById };
