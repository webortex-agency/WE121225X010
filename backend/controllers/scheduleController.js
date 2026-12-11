const ExhibitorSchedule = require('../models/ExhibitorSchedule');
const MovieExhibitorAssignment = require('../models/MovieExhibitorAssignment');
const Movie = require('../models/Movie');
const { writeAudit } = require('../utils/audit');

const DAY_MS = 24 * 60 * 60 * 1000;

const parseDay = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
};

const dayKey = (date) => new Date(date).toISOString().slice(0, 10);

const numberOrNull = (value, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) => {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return undefined;
  return parsed;
};

const resolveExhibitorId = (req) => {
  if (req.user.role === 'admin' && req.body?.exhibitor_id) return String(req.body.exhibitor_id);
  return req.user.exhibitor_id ? String(req.user.exhibitor_id) : null;
};

const serialise = (entry) => ({
  _id: entry._id,
  exhibitor_id: entry.exhibitor_id,
  date: dayKey(entry.date),
  show_number: entry.show_number,
  movie_id: entry.movie_id,
  movie_title: entry.movie_title,
  movie_genre: entry.movie_genre,
  movie_language: entry.movie_language,
  movie_duration: entry.movie_duration,
  poster_url: entry.poster_url,
  show_time: entry.show_time,
  total_seats: entry.total_seats,
  occupied_seats: entry.occupied_seats,
  ticket_price: entry.ticket_price,
  gross_collection: entry.gross_collection,
  ac_charge: entry.ac_charge,
  net_collection: entry.net_collection,
  notes: entry.notes,
  status: entry.status,
});

// @desc    Get the signed-in exhibitor's schedule for a date range
// @route   GET /api/schedules?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
// @access  Private (Exhibitor, Admin)
const getSchedule = async (req, res) => {
  const start = parseDay(req.query.start_date);
  const end = parseDay(req.query.end_date);
  if (!start || !end) {
    return res.status(400).json({ message: 'start_date and end_date must be YYYY-MM-DD' });
  }
  if (end < start || (end - start) / DAY_MS > 62) {
    return res.status(400).json({ message: 'Choose a valid range of up to 62 days' });
  }

  const exhibitorId =
    req.user.role === 'admin' && req.query.exhibitor_id
      ? String(req.query.exhibitor_id)
      : req.user.exhibitor_id
        ? String(req.user.exhibitor_id)
        : null;

  if (!exhibitorId) {
    return res.status(403).json({ message: 'Your account is not linked to an exhibitor profile' });
  }
  if (!/^[a-f0-9]{24}$/i.test(exhibitorId)) {
    return res.status(400).json({ message: 'Invalid exhibitor id' });
  }

  try {
    const entries = await ExhibitorSchedule.find({
      exhibitor_id: exhibitorId,
      date: { $gte: start, $lte: end },
    }).sort({ date: 1, show_number: 1 });

    return res.json({ success: true, data: entries.map(serialise) });
  } catch (error) {
    console.error('[schedules] load error:', error.message);
    return res.status(500).json({ message: 'Could not load schedule' });
  }
};

// @desc    Replace the signed-in exhibitor's schedule for a week
// @route   PUT /api/schedules/week
// @access  Private (Exhibitor, Admin)
const saveWeek = async (req, res) => {
  const start = parseDay(req.body?.start_date);
  const end = parseDay(req.body?.end_date);
  if (!start || !end) {
    return res.status(400).json({ message: 'start_date and end_date must be YYYY-MM-DD' });
  }
  if (end < start || (end - start) / DAY_MS > 31) {
    return res.status(400).json({ message: 'A schedule week must be 31 days or less' });
  }

  const exhibitorId = resolveExhibitorId(req);
  if (!exhibitorId) {
    return res.status(403).json({ message: 'Your account is not linked to an exhibitor profile' });
  }
  if (!/^[a-f0-9]{24}$/i.test(exhibitorId)) {
    return res.status(400).json({ message: 'Invalid exhibitor id' });
  }

  const shows = Array.isArray(req.body?.shows) ? req.body.shows : [];
  if (shows.length > 6 * 32) {
    return res.status(400).json({ message: 'Too many shows in this schedule' });
  }

  try {
    if (shows.some((show) => !show.movie_id)) {
      return res.status(400).json({ message: 'A show is missing its movie' });
    }
    const movieIds = [...new Set(shows.map((show) => String(show.movie_id)))];

    const [movies, assignments] = await Promise.all([
      Movie.find({ movie_id: { $in: movieIds } }).select(
        'movie_id title genre language duration poster_url'
      ),
      MovieExhibitorAssignment.find({
        exhibitor_id: exhibitorId,
        movie_id: { $in: movieIds },
        status: 'active',
      }).select('movie_id'),
    ]);

    const movieByCode = new Map(movies.map((movie) => [movie.movie_id, movie]));
    const assigned = new Set(assignments.map((assignment) => assignment.movie_id));
    const seenSlots = new Set();
    const entries = [];

    for (const show of shows) {
      const date = parseDay(show.date);
      if (!date || date < start || date > end) {
        return res.status(400).json({ message: 'Every show must fall inside the selected week' });
      }
      const showNumber = Number(show.show_number);
      if (!Number.isInteger(showNumber) || showNumber < 1 || showNumber > 6) {
        return res.status(400).json({ message: 'Show numbers must be between 1 and 6' });
      }

      const slot = `${dayKey(date)}-${showNumber}`;
      if (seenSlots.has(slot)) {
        return res.status(400).json({ message: 'Two shows cannot share the same day and slot' });
      }
      seenSlots.add(slot);

      const movie = movieByCode.get(String(show.movie_id || ''));
      if (!movie) return res.status(400).json({ message: 'One or more movies were not found' });
      if (!assigned.has(movie.movie_id)) {
        return res.status(403).json({ message: `You are not assigned to ${movie.title}` });
      }

      const totalSeats = numberOrNull(show.total_seats, { min: 0, max: 100000 });
      const occupiedSeats = numberOrNull(show.occupied_seats, { min: 0, max: 100000 });
      const ticketPrice = numberOrNull(show.ticket_price, { min: 0, max: 100000 });
      if ([totalSeats, occupiedSeats, ticketPrice].includes(undefined)) {
        return res.status(400).json({ message: 'Seat counts and ticket price must be valid numbers' });
      }
      if (totalSeats !== null && occupiedSeats !== null && occupiedSeats > totalSeats) {
        return res.status(400).json({ message: 'Occupied seats cannot exceed total seats' });
      }

      const gross =
        occupiedSeats !== null && ticketPrice !== null ? occupiedSeats * ticketPrice : 0;
      const acCharge = numberOrNull(show.ac_charge, { min: 0, max: 1000000 }) ?? 0;

      entries.push({
        exhibitor_id: exhibitorId,
        date,
        show_number: showNumber,
        movie_id: movie.movie_id,
        movie_title: movie.title,
        movie_genre: movie.genre,
        movie_language: movie.language,
        movie_duration: movie.duration,
        poster_url: movie.poster_url,
        show_time: show.show_time ? String(show.show_time).slice(0, 20) : '',
        total_seats: totalSeats,
        occupied_seats: occupiedSeats,
        ticket_price: ticketPrice,
        gross_collection: gross,
        ac_charge: acCharge,
        net_collection: gross - acCharge,
        notes: show.notes ? String(show.notes).slice(0, 1000) : '',
      });
    }

    const existing = await ExhibitorSchedule.find({
      exhibitor_id: exhibitorId,
      date: { $gte: start, $lte: end },
    }).select('_id date show_number');

    const keep = new Set(entries.map((entry) => `${dayKey(entry.date)}-${entry.show_number}`));
    const staleIds = existing
      .filter((entry) => !keep.has(`${dayKey(entry.date)}-${entry.show_number}`))
      .map((entry) => entry._id);

    if (entries.length > 0) {
      await ExhibitorSchedule.bulkWrite(
        entries.map((entry) => ({
          updateOne: {
            filter: {
              exhibitor_id: entry.exhibitor_id,
              date: entry.date,
              show_number: entry.show_number,
            },
            update: { $set: entry, $setOnInsert: { status: 'draft' } },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }
    if (staleIds.length > 0) {
      await ExhibitorSchedule.deleteMany({ _id: { $in: staleIds } });
    }

    await writeAudit({
      req,
      action: 'exhibitor.schedule.saved',
      entityType: 'ExhibitorSchedule',
      entityId: exhibitorId,
      meta: { start_date: dayKey(start), end_date: dayKey(end), shows: entries.length },
    });

    return res.json({ success: true, saved: entries.length });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'This schedule conflicts with an existing show' });
    }
    console.error('[schedules] save error:', error.message);
    return res.status(500).json({ message: 'Could not save schedule' });
  }
};

module.exports = { getSchedule, saveWeek };
