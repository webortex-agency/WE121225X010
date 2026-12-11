const Movie = require('../models/Movie');
const MovieExhibitorAssignment = require('../models/MovieExhibitorAssignment');

const movieLookup = (id) => {
  const lookup = [{ movie_id: String(id) }];
  if (/^[a-f0-9]{24}$/i.test(String(id))) lookup.push({ _id: id });
  return { $or: lookup };
};

const exhibitsAssignedMovie = async (user, movieId) => {
  if (!user.exhibitor_id) return false;
  const assignment = await MovieExhibitorAssignment.exists({
    movie_id: movieId,
    exhibitor_id: user.exhibitor_id,
    status: 'active',
  });
  return Boolean(assignment);
};

const serialiseMovie = (movie, role) => {
  const plain = movie.toObject ? movie.toObject() : { ...movie };
  const base = {
    _id: plain._id,
    movie_id: plain.movie_id,
    title: plain.title,
    release_date: plain.release_date,
    genre: plain.genre,
    description: plain.description,
    status: plain.status,
    language: plain.language,
    duration: plain.duration,
    poster_url: plain.poster_url,
    created_at: plain.createdAt,
    updated_at: plain.updatedAt,
  };
  if (role !== 'admin') return base;
  return {
    ...base,
    budget: plain.budget,
    revenue_sharing: plain.revenue_sharing,
    is_demo: plain.is_demo,
    created_by: plain.created_by,
  };
};

const canReadMovie = async (user, movie) => {
  if (user.role === 'admin') return true;
  if (user.role === 'manager' || user.role === 'producer') {
    return Boolean(user.assigned_movie_id) && user.assigned_movie_id === movie.movie_id;
  }
  if (user.role === 'exhibitor') return exhibitsAssignedMovie(user, movie.movie_id);
  return false;
};

// @desc    Create a new movie
// @route   POST /api/movies
// @access  Private (Admin)
const numberOrUndefined = (value, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) => {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return null;
  return parsed;
};

const createMovie = async (req, res) => {
  const { title, release_date, genre, description, duration, language, budget } = req.body;

  if (!title || !String(title).trim()) {
    return res.status(400).json({ message: 'Title is required' });
  }
  if (!release_date) {
    return res.status(400).json({ message: 'Release date is required' });
  }
  const releaseDate = new Date(release_date);
  if (Number.isNaN(releaseDate.getTime()) || releaseDate <= new Date()) {
    return res.status(400).json({ message: 'Release date must be in the future' });
  }
  const parsedDuration = numberOrUndefined(duration, { min: 1, max: 600 });
  if (parsedDuration === null) {
    return res.status(400).json({ message: 'Duration must be between 1 and 600 minutes' });
  }
  const parsedBudget = numberOrUndefined(budget, { min: 0 });
  if (parsedBudget === null) {
    return res.status(400).json({ message: 'Budget must be a positive number' });
  }

  try {
    const year = releaseDate.getFullYear();
    const moviesThisYear = await Movie.find({ movie_id: { $regex: `^MOV-${year}-` } }).select('movie_id');
    const sequences = moviesThisYear.map((movie) => parseInt(movie.movie_id.split('-')[2], 10) || 0);
    const maxSeq = sequences.length > 0 ? Math.max(...sequences) : 0;
    const movie_id = `MOV-${year}-${String(maxSeq + 1).padStart(3, '0')}`;

    const movie = await Movie.create({
      movie_id,
      title: String(title).trim().slice(0, 200),
      release_date: releaseDate,
      genre: genre ? String(genre).slice(0, 80) : undefined,
      description: description ? String(description).slice(0, 5000) : undefined,
      duration: parsedDuration,
      language: language ? String(language).trim().slice(0, 60) : undefined,
      budget: parsedBudget,
      created_by: req.user._id,
    });

    return res.status(201).json(movie);
  } catch (error) {
    console.error('[movies] create error:', error.message);
    return res.status(500).json({ message: 'Could not create movie' });
  }
};

// @desc    Get movies visible to the signed-in user
// @route   GET /api/movies
// @access  Private
const getMovies = async (req, res) => {
  try {
    let query = {};
    if (req.user.role === 'manager' || req.user.role === 'producer') {
      if (!req.user.assigned_movie_id) {
        return res.status(403).json({ message: 'No movie is assigned to this account' });
      }
      query = { movie_id: req.user.assigned_movie_id };
    } else if (req.user.role === 'exhibitor') {
      if (!req.user.exhibitor_id) {
        return res.status(403).json({ message: 'Your account is not linked to an exhibitor profile' });
      }
      const assignments = await MovieExhibitorAssignment.find({
        exhibitor_id: req.user.exhibitor_id,
        status: 'active',
      }).select('movie_id');
      query = { movie_id: { $in: assignments.map((assignment) => assignment.movie_id) } };
    } else if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Movie access is not available for this role' });
    }

    const movies = await Movie.find(query).sort({ release_date: -1 });
    return res.json(movies.map((movie) => serialiseMovie(movie, req.user.role)));
  } catch (error) {
    return res.status(500).json({ message: 'Could not load movies' });
  }
};

// @desc    Get movie by ID
// @route   GET /api/movies/:id
// @access  Private
const getMovieById = async (req, res) => {
  try {
    const movie = await Movie.findOne(movieLookup(req.params.id));
    if (!movie || !(await canReadMovie(req.user, movie))) {
      return res.status(404).json({ message: 'Movie not found' });
    }
    return res.json(movie);
  } catch (error) {
    return res.status(500).json({ message: 'Could not load movie' });
  }
};

// @desc    Update movie details
// @route   PUT /api/movies/:id
// @access  Private (Admin)
const updateMovie = async (req, res) => {
  const { title, release_date, genre, description, status, duration, language, budget } = req.body;

  try {
    const movie = await Movie.findOne(movieLookup(req.params.id));
    if (!movie) return res.status(404).json({ message: 'Movie not found' });

    if (title) movie.title = String(title).trim().slice(0, 200);
    if (release_date) {
      const releaseDate = new Date(release_date);
      if (Number.isNaN(releaseDate.getTime())) {
        return res.status(400).json({ message: 'Enter a valid release date' });
      }
      movie.release_date = releaseDate;
    }
    if (genre !== undefined) movie.genre = String(genre).slice(0, 80);
    if (description !== undefined) movie.description = String(description).slice(0, 5000);
    if (status && ['active', 'inactive'].includes(status)) movie.status = status;
    if (language !== undefined) movie.language = String(language).trim().slice(0, 60);
    if (duration !== undefined) {
      const parsedDuration = numberOrUndefined(duration, { min: 1, max: 600 });
      if (parsedDuration === null) {
        return res.status(400).json({ message: 'Duration must be between 1 and 600 minutes' });
      }
      movie.duration = parsedDuration;
    }
    if (budget !== undefined) {
      const parsedBudget = numberOrUndefined(budget, { min: 0 });
      if (parsedBudget === null) {
        return res.status(400).json({ message: 'Budget must be a positive number' });
      }
      movie.budget = parsedBudget;
    }

    const updatedMovie = await movie.save();
    return res.json(updatedMovie);
  } catch (error) {
    return res.status(500).json({ message: 'Could not update movie' });
  }
};

// @desc    Soft delete movie
// @route   DELETE /api/movies/:id
// @access  Private (Admin)
const deleteMovie = async (req, res) => {
  try {
    const movie = await Movie.findOne(movieLookup(req.params.id));
    if (!movie) return res.status(404).json({ message: 'Movie not found' });

    movie.status = 'inactive';
    await movie.save();
    return res.json({ message: 'Movie deleted successfully' });
  } catch (error) {
    return res.status(500).json({ message: 'Could not delete movie' });
  }
};

module.exports = { createMovie, getMovies, getMovieById, updateMovie, deleteMovie };

