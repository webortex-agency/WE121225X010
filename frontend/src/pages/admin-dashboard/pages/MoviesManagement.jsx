import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import RoleBasedNavigation from '../../../components/ui/RoleBasedNavigation';
import SearchInterface from '../../../components/ui/SearchInterface';
import Button from '../../../components/ui/Button';
import Icon from '../../../components/AppIcon';
import MovieCard from '../components/MovieCard';
import MovieFormModal from '../components/MovieFormModal';
import {
  selectFilteredMovies,
  selectMoviesLoading,
  selectMoviesFilter,
  setFilter,
  fetchMovies
} from '../../../store/moviesSlice';

const getMovieId = (movie) => movie?._id || movie?.movie_id || movie?.id;
const getMovieGenres = (movie) =>
  Array.isArray(movie?.genres) ? movie.genres : movie?.genre ? [movie.genre] : [];
const getMoviePoster = (movie) => movie?.posterUrl || movie?.poster_url;
const getMovieReleaseDate = (movie) => movie?.releaseDate || movie?.release_date;
const getMovieStatus = (movie) => (movie?.status || 'active').toLowerCase();
const getMovieBudget = (movie) => Number(movie?.budget) || 0;
const getMovieExhibitorCount = (movie) =>
  movie?.exhibitorCount ?? movie?.exhibitor_count ?? movie?.assignments?.length ?? 0;

const MoviesManagement = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const movies = useSelector(selectFilteredMovies);
  const loading = useSelector(selectMoviesLoading);
  const filter = useSelector(selectMoviesFilter);
  
  const [viewMode, setViewMode] = useState('grid'); // 'grid' or 'list'
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingMovie, setEditingMovie] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = viewMode === 'grid' ? 9 : 10;

  // Load movies from backend on mount
  useEffect(() => {
    dispatch(fetchMovies());
  }, [dispatch]);

  // Calculate pagination
  const totalPages = Math.ceil(movies.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedMovies = movies.slice(startIndex, startIndex + itemsPerPage);

  // Reset to first page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [filter]);

  const handleFilterChange = (newFilter) => {
    dispatch(setFilter(newFilter));
  };

  const handleStatusFilter = (status) => {
    handleFilterChange({ status });
  };

  const handleGenreFilter = (genres) => {
    handleFilterChange({ genre: genres });
  };

  const handleSearch = (search) => {
    handleFilterChange({ search });
  };

  const handleAddMovie = () => {
    setEditingMovie(null);
    setShowAddModal(true);
  };

  const handleEditMovie = (movie) => {
    setEditingMovie(movie);
    setShowAddModal(true);
  };

  const handleViewCollections = (movieId) => {
    // Navigate to collections page filtered by movie
    console.log('Viewing collections for movie:', movieId);
    // This would navigate to a collections page with movie filter
  };

  const handleCloseModal = () => {
    setShowAddModal(false);
    setEditingMovie(null);
  };

  const statusOptions = [
    { value: 'all', label: 'All Status' },
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
    { value: 'upcoming', label: 'Upcoming' }
  ];

  const genreOptions = [
    'Action', 'Drama', 'Comedy', 'Thriller', 'Romance', 'Horror', 
    'Adventure', 'Sci-Fi', 'Fantasy', 'Biography', 'History', 
    'Crime', 'Animation'
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Icon name="Loader2" size={48} className="animate-spin text-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Loading movies...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <RoleBasedNavigation userRole="admin" />
      {/* <QuickActionToolbar userRole="admin" /> */}
      
      <div className="main-content">
        <div className="content-container">
          <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="app-label">Catalogue</p>
              <h1 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[#111111]">Movies</h1>
              <p className="mt-2 text-sm text-[#7D7263]">View, edit and add releases for your distributors.</p>
            </div>
            <Button onClick={handleAddMovie} iconName="Plus" iconPosition="left">
              Add new movie
            </Button>
          </div>

          <div className="app-card mb-6 p-4 sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-2">
                {statusOptions.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => handleStatusFilter(option.value)}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                      filter.status === option.value
                        ? 'bg-[#111111] text-white'
                        : 'bg-[#F5F0E7] text-[#6B6257] hover:bg-[#EFE9DE]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 rounded-full border border-[#E2D9CB] bg-white p-1">
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`rounded-full p-2 transition-colors ${
                      viewMode === 'grid' ? 'bg-[#111111] text-white' : 'text-[#8A7F6F] hover:text-[#111111]'
                    }`}
                    aria-label="Grid view"
                  >
                    <Icon name="Grid3X3" size={16} />
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    className={`rounded-full p-2 transition-colors ${
                      viewMode === 'list' ? 'bg-[#111111] text-white' : 'text-[#8A7F6F] hover:text-[#111111]'
                    }`}
                    aria-label="List view"
                  >
                    <Icon name="List" size={16} />
                  </button>
                </div>

                <div className="w-full sm:w-72">
                  <SearchInterface placeholder="Search movies…" onSearch={handleSearch} />
                </div>
              </div>
            </div>

            {/* Genre Filter */}
            <div className="flex flex-wrap gap-2">
              <span className="text-sm font-medium text-muted-foreground mr-2">Genres:</span>
              {genreOptions.map((genre) => (
                <button
                  key={genre}
                  onClick={() => {
                    const newGenres = filter.genre.includes(genre)
                      ? filter.genre.filter(g => g !== genre)
                      : [...filter.genre, genre];
                    handleGenreFilter(newGenres);
                  }}
                  className={`px-2 py-1 text-xs font-medium rounded transition-colors ${
                    filter.genre.includes(genre)
                      ? 'bg-primary/10 text-primary border border-primary/30'
                      : 'bg-muted text-muted-foreground hover:bg-muted/80'
                  }`}
                >
                  {genre}
                </button>
              ))}
            </div>
          </div>

          {/* Movies Display */}
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-6">
              {paginatedMovies.map((movie, index) => (
                <MovieCard
                  key={getMovieId(movie) || index}
                  movie={movie}
                  onEdit={handleEditMovie}
                  onViewCollections={handleViewCollections}
                />
              ))}
            </div>
          ) : (
            <div className="bg-card border border-border rounded-lg overflow-hidden mb-6">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="text-left p-4 font-medium text-foreground">Title</th>
                      <th className="text-left p-4 font-medium text-foreground">Release Date</th>
                      <th className="text-left p-4 font-medium text-foreground">Genre</th>
                      <th className="text-left p-4 font-medium text-foreground">Status</th>
                      <th className="text-left p-4 font-medium text-foreground">Exhibitors</th>
                      <th className="text-left p-4 font-medium text-foreground">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedMovies.map((movie, index) => (
                      <tr key={getMovieId(movie) || index} className={index % 2 === 0 ? 'bg-background' : 'bg-muted/20'}>
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-16 bg-muted rounded flex items-center justify-center">
                              {getMoviePoster(movie) ? (
                                <img 
                                  src={getMoviePoster(movie)}
                                  alt={movie.title}
                                  className="w-full h-full object-cover rounded"
                                />
                              ) : (
                                <Icon name="Film" size={20} className="text-muted-foreground" />
                              )}
                            </div>
                            <div>
                              <p className="font-medium text-foreground">{movie.title || 'Untitled movie'}</p>
                              <p className="text-sm text-muted-foreground">₹{(getMovieBudget(movie) / 10000000).toFixed(1)}Cr budget</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-4 text-muted-foreground">
                          {(() => {
                            const date = new Date(getMovieReleaseDate(movie));
                            return Number.isNaN(date.getTime())
                              ? '—'
                              : date.toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric'
                                });
                          })()}
                        </td>
                        <td className="p-4">
                          <div className="flex flex-wrap gap-1">
                            {getMovieGenres(movie).slice(0, 2).map((genre) => (
                              <span
                                key={genre}
                                className="rounded-full bg-[#EEE7FB] px-2.5 py-1 text-[11px] font-medium text-[#6D4EDB]"
                              >
                                {genre}
                              </span>
                            ))}
                            {getMovieGenres(movie).length > 2 && (
                              <span className="rounded-full bg-[#F1ECE2] px-2.5 py-1 text-[11px] font-medium text-[#7D7263]">
                                +{getMovieGenres(movie).length - 2}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-4">
                          <span className={`rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                            getMovieStatus(movie) === 'active'
                              ? 'bg-green-100 text-green-800'
                              : getMovieStatus(movie) === 'upcoming'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}>
                            {getMovieStatus(movie).charAt(0).toUpperCase() + getMovieStatus(movie).slice(1)}
                          </span>
                        </td>
                        <td className="p-4 text-muted-foreground">
                          {getMovieExhibitorCount(movie)}
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleEditMovie(movie)}
                              iconName="Edit"
                            >
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleViewCollections(getMovieId(movie))}
                              iconName="BarChart3"
                            >
                              Collections
                            </Button>
                          </div>
                        </td>
                      </tr>

                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Empty State */}
          {paginatedMovies.length === 0 && (
            <div className="text-center py-12">
              <Icon name="Film" size={48} className="mx-auto mb-4 text-muted-foreground opacity-50" />
              <h3 className="text-lg font-medium text-foreground mb-2">No movies found</h3>
              <p className="text-muted-foreground mb-4">
                {movies.length === 0 
                  ? "Get started by adding your first movie"
                  : "Try adjusting your filters to see more results"
                }
              </p>
              {movies.length === 0 && (
                <Button onClick={handleAddMovie} iconName="Plus" iconPosition="left">
                  Add New Movie
                </Button>
              )}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Showing {startIndex + 1} to {Math.min(startIndex + itemsPerPage, movies.length)} of {movies.length} movies
              </p>
              
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  iconName="ChevronLeft"
                >
                  Previous
                </Button>
                
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                    <button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      className={`px-3 py-1.5 text-sm font-medium rounded transition-colors ${
                        currentPage === page
                          ? 'bg-primary text-white'
                          : 'text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      {page}
                    </button>
                  ))}
                </div>
                
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
                  iconName="ChevronRight"
                  iconPosition="right"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Movie Modal */}
      {showAddModal && (
        <MovieFormModal
          movie={editingMovie}
          onClose={handleCloseModal}
        />
      )}
    </div>
  );
};

export default MoviesManagement;
