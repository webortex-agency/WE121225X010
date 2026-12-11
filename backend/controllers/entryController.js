const ShowEntry = require('../models/ShowEntry');
const Exhibitor = require('../models/Exhibitor');
const Movie = require('../models/Movie');
const MovieExhibitorAssignment = require('../models/MovieExhibitorAssignment');
const { detectFlags } = require('../utils/entryFlags');
const { writeAudit } = require('../utils/audit');
const { storeSlip, readSlip } = require('../utils/slipUpload');

const SHOWS = ['morning', 'matinee', 'first', 'second'];

const dayRange = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
};

const average = (arr) => (arr.length ? arr.reduce((s, n) => s + n, 0) / arr.length : null);

const previousTicketsFor = async (theatreId, movieId) => {
  const rows = await ShowEntry.find({
    theatre_id: theatreId,
    movie_id: movieId,
    status: 'approved',
    adjustment_of: null,
  })
    .sort({ date: -1 })
    .limit(10)
    .select('tickets_sold');
  return average(rows.map((r) => Number(r.tickets_sold) || 0));
};

const buildFlags = async ({ entry, theatre, excludeId = null }) => {
  const duplicate = await ShowEntry.findOne({
    theatre_id: theatre._id,
    movie_id: entry.movie_id,
    show: entry.show,
    date: { $gte: entry.date.start, $lt: entry.date.end },
    status: { $ne: 'rejected' },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  });
  const prev = await previousTicketsFor(theatre._id, entry.movie_id);
  return detectFlags({
    entry,
    theatre,
    previousAverageTickets: prev,
    duplicateExists: Boolean(duplicate),
    slipUploaded: Boolean(entry.slip_photo_key),
  });
};

const validateEntryBody = (body) => {
  const errors = [];
  const movie_id = body.movie_id;
  const show = body.show;
  const price = Number(body.ticket_price);
  const tickets = Number(body.tickets_sold);
  const range = dayRange(body.date);

  if (!movie_id) errors.push('movie is required');
  if (!SHOWS.includes(show)) errors.push('show must be morning, matinee, first or second');
  if (!Number.isFinite(price) || price < 0 || price > 1000000) {
    errors.push('ticket price must be between 0 and 1,000,000');
  }
  if (!Number.isInteger(tickets) || tickets < 0 || tickets > 10000000) {
    errors.push('tickets sold must be a whole number between 0 and 10,000,000');
  }
  if (!range) errors.push('a valid date is required');
  if (range && range.start.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
    errors.push('show date cannot be in the future');
  }

  return { errors, movie_id, show, price, tickets, range };
};

// @desc    Submit a per-show entry
// @route   POST /api/entries
// @access  Private (Exhibitor)
const submitEntry = async (req, res) => {
  const { errors, movie_id, show, price, tickets, range } = validateEntryBody(req.body);
  if (errors.length) return res.status(400).json({ message: errors.join('; ') });

  try {
    const theatre = await Exhibitor.findOne({ _id: req.user.exhibitor_id });
    if (!theatre) return res.status(403).json({ message: 'Your theatre profile was not found' });

    const movie = await Movie.findOne({ movie_id });
    if (!movie) return res.status(404).json({ message: 'Movie not found' });

    const assignment = await MovieExhibitorAssignment.findOne({
      movie_id,
      exhibitor_id: theatre._id,
      status: 'active',
    });
    if (!assignment) return res.status(403).json({ message: 'This movie is not assigned to your theatre' });

    const flags = await buildFlags({
      entry: {
        movie_id,
        show,
        ticket_price: price,
        tickets_sold: tickets,
        date: range,
        slip_photo_key: null,
      },
      theatre,
    });

    const entry = await ShowEntry.create({
      theatre_id: theatre._id,
      movie_id,
      date: range.start,
      show,
      ticket_price: price,
      tickets_sold: tickets,
      status: 'pending',
      flags,
      submitted_by: req.user._id,
    });

    await writeAudit({
      req,
      action: 'entry.submit',
      entityType: 'ShowEntry',
      entityId: entry._id,
      after: entry.toObject(),
    });

    return res.status(201).json({ message: 'Entry submitted for review', entry });
  } catch (error) {
    console.error('[entries] submit failed:', error.message);
    return res.status(500).json({ message: 'Could not submit entry' });
  }
};

// @desc    List the exhibitor's own entries + daily summary
// @route   GET /api/entries/my
// @access  Private (Exhibitor)
const getMyEntries = async (req, res) => {
  try {
    const theatre = await Exhibitor.findOne({ _id: req.user.exhibitor_id });
    if (!theatre) return res.status(403).json({ message: 'Your theatre profile was not found' });

    const query = { theatre_id: theatre._id };
    if (req.query.date) {
      const range = dayRange(req.query.date);
      if (range) query.date = { $gte: range.start, $lt: range.end };
    }
    if (req.query.status && req.query.status !== 'all') query.status = req.query.status;
    if (req.query.movie_id) query.movie_id = req.query.movie_id;

    const entries = await ShowEntry.find(query).sort({ date: -1, show: 1 }).limit(200);

    const summary = entries.reduce(
      (acc, e) => {
        acc[e.status] = (acc[e.status] || 0) + 1;
        acc.totalTickets += Number(e.billing_ticket_delta ?? e.tickets_sold) || 0;
        acc.gross += Number(e.billing_gross_delta ?? e.gross_amount) || 0;
        return acc;
      },
      { pending: 0, approved: 0, rejected: 0, adjustment: 0, totalTickets: 0, gross: 0 }
    );

    return res.json({ entries, summary });
  } catch (error) {
    return res.status(500).json({ message: 'Could not load entries' });
  }
};

// @desc    Pre-fill last used movie and price
// @route   GET /api/entries/prefill
// @access  Private (Exhibitor)
const getPrefill = async (req, res) => {
  try {
    const last = await ShowEntry.findOne({ submitted_by: req.user._id }).sort({ createdAt: -1 });
    return res.json({
      movie_id: last?.movie_id || null,
      ticket_price: last?.ticket_price ?? null,
      show: last?.show || 'first',
    });
  } catch (error) {
    return res.status(500).json({ message: 'Could not load pre-fill' });
  }
};

// @desc    Edit a pending entry only
// @route   PUT /api/entries/:id
// @access  Private (Exhibitor)
const updateEntry = async (req, res) => {
  try {
    const entry = await ShowEntry.findOne({ _id: req.params.id, submitted_by: req.user._id });
    if (!entry) return res.status(404).json({ message: 'Entry not found' });
    if (entry.status !== 'pending' || entry.locked) {
      return res.status(409).json({ message: 'Only pending entries can be edited' });
    }

    const before = entry.toObject();
    const { price, tickets, range } = validateEntryBody({ ...entry.toObject(), ...req.body });
    if (req.body.ticket_price !== undefined) entry.ticket_price = price;
    if (req.body.tickets_sold !== undefined) entry.tickets_sold = tickets;
    if (req.body.date !== undefined && range) entry.date = range.start;
    if (req.body.show !== undefined && SHOWS.includes(req.body.show)) entry.show = req.body.show;

    const theatre = await Exhibitor.findOne({ _id: entry.theatre_id });
    entry.flags = await buildFlags({ entry, theatre, excludeId: entry._id });
    await entry.save();

    await writeAudit({
      req,
      action: 'entry.update',
      entityType: 'ShowEntry',
      entityId: entry._id,
      before,
      after: entry.toObject(),
    });

    return res.json({ message: 'Entry updated', entry });
  } catch (error) {
    return res.status(500).json({ message: 'Could not update entry' });
  }
};

// @desc    Upload a slip photo for a pending entry
// @route   POST /api/entries/:id/slip
// @access  Private (Exhibitor)
const uploadSlipForEntry = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    const entry = await ShowEntry.findOne({ _id: req.params.id, submitted_by: req.user._id });
    if (!entry) return res.status(404).json({ message: 'Entry not found' });
    if (entry.status !== 'pending') return res.status(409).json({ message: 'Slips can only be attached to pending entries' });

    const key = await storeSlip({
      buffer: req.file.buffer,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      organisationId: req.user.organisation_id,
      entryId: entry._id,
    });

    entry.slip_photo_key = key;
    if (!entry.flags.includes('slip_needs_manual_check')) entry.flags.push('slip_needs_manual_check');
    await entry.save();

    await writeAudit({ req, action: 'entry.slip.upload', entityType: 'ShowEntry', entityId: entry._id, meta: { key } });
    return res.json({ message: 'Slip uploaded', entry });
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Could not upload slip' });
  }
};

// @desc    Admin review list
// @route   GET /api/entries/review
// @access  Private (Admin, Manager)
const reviewEntries = async (req, res) => {
  try {
    const query = {};
    if (req.user.role === 'manager') {
      if (!req.user.assigned_movie_id) {
        return res.status(403).json({ message: 'No movie is assigned to this account' });
      }
      query.movie_id = req.user.assigned_movie_id;
    } else if (req.query.movie_id) {
      query.movie_id = req.query.movie_id;
    }
    if (req.query.status && req.query.status !== 'all') query.status = req.query.status;
    if (req.query.theatre_id) query.theatre_id = req.query.theatre_id;
    if (req.query.date) {
      const range = dayRange(req.query.date);
      if (range) query.date = { $gte: range.start, $lt: range.end };
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const total = await ShowEntry.countDocuments(query);
    const entries = await ShowEntry.find(query)
      .populate('theatre_id', 'name theater_location seat_capacity price_slabs')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    return res.json({ entries, total, page, pages: Math.ceil(total / limit) });
  } catch (error) {
    return res.status(500).json({ message: 'Could not load review queue' });
  }
};

// @desc    Approve and lock an entry
// @route   PUT /api/entries/:id/approve
// @access  Private (Admin)
const approveEntry = async (req, res) => {
  try {
    const entry = await ShowEntry.findOne({ _id: req.params.id });
    if (!entry) return res.status(404).json({ message: 'Entry not found' });
    if (entry.status === 'approved') return res.status(409).json({ message: 'Entry is already approved' });
    if (entry.status === 'rejected') return res.status(409).json({ message: 'Rejected entries cannot be approved; create a correction instead' });

    const before = entry.toObject();
    entry.status = 'approved';
    entry.locked = true;
    entry.approved_by = req.user._id;
    entry.approved_at = new Date();
    entry.reviewed_by = req.user._id;
    entry.reviewed_at = new Date();
    entry.rejection_reason = null;
    await entry.save();

    await writeAudit({ req, action: 'entry.approve', entityType: 'ShowEntry', entityId: entry._id, before, after: entry.toObject() });
    return res.json({ message: 'Entry approved and locked', entry });
  } catch (error) {
    return res.status(500).json({ message: 'Could not approve entry' });
  }
};

// @desc    Reject an entry with a reason
// @route   PUT /api/entries/:id/reject
// @access  Private (Admin)
const rejectEntry = async (req, res) => {
  const reason = String(req.body.reason || '').trim();
  if (!reason) return res.status(400).json({ message: 'A rejection reason is required' });

  try {
    const entry = await ShowEntry.findOne({ _id: req.params.id });
    if (!entry) return res.status(404).json({ message: 'Entry not found' });
    if (entry.locked) return res.status(409).json({ message: 'Approved entries are locked' });

    const before = entry.toObject();
    entry.status = 'rejected';
    entry.rejection_reason = reason;
    entry.reviewed_by = req.user._id;
    entry.reviewed_at = new Date();
    await entry.save();

    await writeAudit({ req, action: 'entry.reject', entityType: 'ShowEntry', entityId: entry._id, before, after: entry.toObject(), meta: { reason } });
    return res.json({ message: 'Entry rejected', entry });
  } catch (error) {
    return res.status(500).json({ message: 'Could not reject entry' });
  }
};

// @desc    Create a linked correction (never overwrites the original)
// @route   POST /api/entries/:id/correct
// @access  Private (Admin)
const correctEntry = async (req, res) => {
  const reason = String(req.body.reason || '').trim();
  if (!reason) return res.status(400).json({ message: 'A correction reason is required' });

  try {
    const original = await ShowEntry.findOne({ _id: req.params.id });
    if (!original) return res.status(404).json({ message: 'Entry not found' });

    const correctedTickets = req.body.tickets_sold !== undefined ? Number(req.body.tickets_sold) : original.tickets_sold;
    const correctedPrice = req.body.ticket_price !== undefined ? Number(req.body.ticket_price) : original.ticket_price;
    if (!Number.isInteger(correctedTickets) || correctedTickets < 0) {
      return res.status(400).json({ message: 'Corrected tickets must be a whole number of zero or more' });
    }
    if (!Number.isFinite(correctedPrice) || correctedPrice < 0) {
      return res.status(400).json({ message: 'Corrected price must be zero or more' });
    }

    // Approved original: bill only the difference. Rejected original: bill the
    // corrected amount once (the original was never billed).
    const originalBilled = original.status === 'approved' ? Number(original.billing_ticket_delta ?? original.tickets_sold) : 0;
    const delta = correctedTickets - originalBilled;

    const correctedGross = Math.round(correctedPrice * correctedTickets);
    const originalBilledGross = original.status === 'approved' ? Number(original.billing_gross_delta ?? original.gross_amount) || 0 : 0;
    const grossDelta = correctedGross - originalBilledGross;

    const adjustment = await ShowEntry.create({
      theatre_id: original.theatre_id,
      movie_id: original.movie_id,
      date: original.date,
      show: original.show,
      ticket_price: correctedPrice,
      tickets_sold: correctedTickets,
      billing_ticket_delta: delta,
      billing_gross_delta: grossDelta,
      status: 'adjustment',
      locked: true,
      adjustment_of: original._id,
      correction_reason: reason,
      approved_by: req.user._id,
      approved_at: new Date(),
      reviewed_by: req.user._id,
      reviewed_at: new Date(),
      submitted_by: original.submitted_by,
    });

    await writeAudit({
      req,
      action: 'entry.correct',
      entityType: 'ShowEntry',
      entityId: adjustment._id,
      before: original.toObject(),
      after: adjustment.toObject(),
      meta: { reason, adjustment_of: String(original._id), billing_ticket_delta: delta },
    });

    return res.status(201).json({ message: 'Correction created', entry: adjustment });
  } catch (error) {
    console.error('[entries] correction failed:', error.message);
    return res.status(500).json({ message: 'Could not create correction' });
  }
};

// @desc    Verified Books — approved summary per movie, no theatre names/terms
// @route   GET /api/entries/verified-books/:movie_id
// @access  Private (Admin, Manager, Producer)
const getVerifiedBooks = async (req, res) => {
  try {
    const movie = await Movie.findOne({ movie_id: req.params.movie_id });
    if (!movie) return res.status(404).json({ message: 'Movie not found' });

    const entries = await ShowEntry.find({
      movie_id: req.params.movie_id,
      status: { $in: ['approved', 'adjustment'] },
    }).select('date gross_amount billing_gross_delta billing_ticket_delta tickets_sold');

    const byDay = new Map();
    let totalTickets = 0;
    let totalGross = 0;
    entries.forEach((e) => {
      const key = new Date(e.date).toISOString().slice(0, 10);
      const row = byDay.get(key) || { date: key, tickets: 0, gross: 0, entries: 0 };
      const tickets = Number(e.billing_ticket_delta ?? e.tickets_sold) || 0;
      row.tickets += tickets;
      row.gross += Number(e.billing_gross_delta ?? e.gross_amount) || 0;
      row.entries += 1;
      byDay.set(key, row);
      totalTickets += tickets;
      totalGross += Number(e.billing_gross_delta ?? e.gross_amount) || 0;
    });

    return res.json({
      movie_id: movie.movie_id,
      title: movie.title,
      language: movie.language,
      verified: true,
      note: 'Approved entries only. Theatre identities and agreement terms are hidden.',
      totalTickets,
      totalGross,
      entryCount: entries.length,
      byDay: [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : 1)),
    });
  } catch (error) {
    return res.status(500).json({ message: 'Could not build verified books' });
  }
};

// @desc    Download a slip (tenant + role checked)
// @route   GET /api/entries/:id/slip
// @access  Private (Admin, Manager)
const downloadSlip = async (req, res) => {
  try {
    const entry = await ShowEntry.findOne({ _id: req.params.id });
    if (!entry || !entry.slip_photo_key) return res.status(404).json({ message: 'Slip not found' });
    if (
      req.user.role === 'manager' &&
      (!req.user.assigned_movie_id || entry.movie_id !== req.user.assigned_movie_id)
    ) {
      return res.status(404).json({ message: 'Slip not found' });
    }
    const buffer = await readSlip(entry.slip_photo_key);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="slip"');
    return res.send(buffer);
  } catch (error) {
    return res.status(404).json({ message: 'Slip not available' });
  }
};

module.exports = {
  submitEntry,
  getMyEntries,
  getPrefill,
  updateEntry,
  uploadSlipForEntry,
  reviewEntries,
  approveEntry,
  rejectEntry,
  correctEntry,
  getVerifiedBooks,
  downloadSlip,
};
