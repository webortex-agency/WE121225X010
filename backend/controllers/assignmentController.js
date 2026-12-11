const MovieExhibitorAssignment = require('../models/MovieExhibitorAssignment');
const Movie = require('../models/Movie');
const Exhibitor = require('../models/Exhibitor');

const moviesByCode = async (assignments) => {
  const movieIds = [...new Set(assignments.map((assignment) => assignment.movie_id).filter(Boolean))];
  const movies = await Movie.find({ movie_id: { $in: movieIds } }).select(
    'movie_id title release_date genre status poster_url language duration'
  );
  return new Map(movies.map((movie) => [movie.movie_id, movie]));
};

const serialiseAssignments = async (assignments, { includeExhibitor = false } = {}) => {
  const byCode = await moviesByCode(assignments);
  return assignments.map((assignment) => {
    const plain = assignment.toObject ? assignment.toObject() : { ...assignment };
    const movie = byCode.get(plain.movie_id);
    if (includeExhibitor) {
      return {
        ...plain,
        movie: movie || null,
      };
    }
    return {
      ...plain,
      exhibitor: plain.exhibitor_id && typeof plain.exhibitor_id === 'object' ? plain.exhibitor_id : null,
      exhibitor_id:
        plain.exhibitor_id && typeof plain.exhibitor_id === 'object'
          ? plain.exhibitor_id._id
          : plain.exhibitor_id,
      movie: movie || null,
    };
  });
};

// @desc    Create movie-exhibitor assignments
// @route   POST /api/assignments
// @access  Private (Admin)
const createAssignments = async (req, res) => {
  const { movie_id, exhibitor_ids } = req.body;

  if (!movie_id) return res.status(400).json({ message: 'Movie ID is required' });
  if (!Array.isArray(exhibitor_ids) || exhibitor_ids.length === 0) {
    return res.status(400).json({ message: 'At least one exhibitor ID is required' });
  }

  try {
    const movieLookup = [{ movie_id: String(movie_id) }];
    if (/^[a-f0-9]{24}$/i.test(String(movie_id))) movieLookup.push({ _id: movie_id });
    const movie = await Movie.findOne({ $or: movieLookup });
    if (!movie) return res.status(404).json({ message: 'Movie not found' });

    const uniqueExhibitorIds = [
      ...new Set(exhibitor_ids.map((id) => String(id)).filter((id) => id.match(/^[a-f0-9]{24}$/i))),
    ];
    if (uniqueExhibitorIds.length !== exhibitor_ids.length) {
      return res.status(400).json({ message: 'One or more exhibitor IDs are invalid' });
    }

    const exhibitors = await Exhibitor.find({ _id: { $in: uniqueExhibitorIds } });
    if (exhibitors.length !== uniqueExhibitorIds.length) {
      return res.status(404).json({ message: 'One or more exhibitors not found' });
    }

    const existing = await MovieExhibitorAssignment.find({
      movie_id: movie.movie_id,
      exhibitor_id: { $in: uniqueExhibitorIds },
      status: 'active',
    }).select('exhibitor_id');
    const alreadyAssigned = new Set(existing.map((assignment) => String(assignment.exhibitor_id)));

    const assignments = uniqueExhibitorIds
      .filter((exhibitorId) => !alreadyAssigned.has(exhibitorId))
      .map((exhibitorId) => ({
        movie_id: movie.movie_id,
        exhibitor_id: exhibitorId,
        status: 'active',
        assigned_date: new Date(),
      }));

    if (assignments.length > 0) await MovieExhibitorAssignment.insertMany(assignments);

    return res.status(201).json({
      success: true,
      message: `${assignments.length} new assignment${assignments.length === 1 ? '' : 's'} created`,
      data: {
        assignments_created: assignments.length,
        already_assigned: alreadyAssigned.size,
        movie_id: movie.movie_id,
        exhibitor_ids: uniqueExhibitorIds,
      },
    });
  } catch (error) {
    console.error('[assignments] create error:', error.message);
    return res.status(500).json({ message: 'Could not create assignments' });
  }
};

// @desc    Get assignments for a movie
// @route   GET /api/assignments/movie/:movie_id
// @access  Private (Admin)
const getAssignmentsByMovie = async (req, res) => {
  try {
    const lookup = [{ movie_id: String(req.params.movie_id) }];
    if (/^[a-f0-9]{24}$/i.test(String(req.params.movie_id))) lookup.push({ _id: req.params.movie_id });
    const movie = await Movie.findOne({ $or: lookup });
    if (!movie) return res.status(404).json({ message: 'Movie not found' });

    const assignments = await MovieExhibitorAssignment.find({
      movie_id: movie.movie_id,
      status: 'active',
    })
      .populate('exhibitor_id', 'name email theater_location phone')
      .sort({ assigned_date: -1 });

    return res.json({ success: true, data: await serialiseAssignments(assignments) });
  } catch (error) {
    return res.status(500).json({ message: 'Could not load assignments' });
  }
};

// @desc    Get active assignments for the signed-in exhibitor
// @route   GET /api/assignments/mine
// @access  Private (Exhibitor)
const getMyAssignments = async (req, res) => {
  try {
    if (!req.user.exhibitor_id) {
      return res.status(403).json({ message: 'Your account is not linked to an exhibitor profile' });
    }
    const assignments = await MovieExhibitorAssignment.find({
      exhibitor_id: req.user.exhibitor_id,
      status: 'active',
    }).sort({ assigned_date: -1 });

    return res.json({ success: true, data: await serialiseAssignments(assignments) });
  } catch (error) {
    return res.status(500).json({ message: 'Could not load your movies' });
  }
};

// @desc    Remove a movie-exhibitor assignment
// @route   DELETE /api/assignments/:assignment_id
// @access  Private (Admin)
const removeAssignment = async (req, res) => {
  try {
    const assignment = await MovieExhibitorAssignment.findById(req.params.assignment_id);
    if (!assignment) return res.status(404).json({ message: 'Assignment not found' });

    assignment.status = 'removed';
    assignment.removed_date = new Date();
    await assignment.save();

    return res.json({ message: 'Assignment removed successfully' });
  } catch (error) {
    return res.status(500).json({ message: 'Could not remove assignment' });
  }
};

// @desc    Get assignments for a specific exhibitor
// @route   GET /api/assignments/exhibitor/:exhibitor_id
// @access  Private (Admin)
const getAssignmentsByExhibitor = async (req, res) => {
  try {
    const assignments = await MovieExhibitorAssignment.find({
      exhibitor_id: req.params.exhibitor_id,
      status: 'active',
    })
      .populate('exhibitor_id', 'name email theater_location phone')
      .sort({ assigned_date: -1 });

    return res.json({ success: true, data: await serialiseAssignments(assignments) });
  } catch (error) {
    return res.status(500).json({ message: 'Could not load assignments' });
  }
};

module.exports = {
  createAssignments,
  getAssignmentsByMovie,
  getMyAssignments,
  removeAssignment,
  getAssignmentsByExhibitor,
};
