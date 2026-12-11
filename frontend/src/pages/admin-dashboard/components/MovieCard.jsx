import { useState } from 'react';
import Button from '../../../components/ui/Button';
import Icon from '../../../components/AppIcon';

const MovieCard = ({ movie, onEdit, onViewCollections }) => {
  const [imageError, setImageError] = useState(false);

  const id = movie?._id || movie?.movie_id || movie?.id;
  const status = (movie?.status || 'active').toLowerCase();
  const title = movie?.title || 'Untitled movie';
  const releaseDate = movie?.releaseDate || movie?.release_date;
  const posterUrl = movie?.posterUrl || movie?.poster_url;
  const budget = Number(movie?.budget) || 0;
  const duration = movie?.duration ?? movie?.runtime ?? null;
  const exhibitorCount =
    movie?.exhibitorCount ?? movie?.exhibitor_count ?? movie?.assignments?.length ?? 0;
  const totalCollections = Number(movie?.totalCollections ?? movie?.total_collections) || 0;

  const formatCurrency = (value) => {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return '—';
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`;
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
    return `₹${amount.toLocaleString('en-IN')}`;
  };

  const formattedRelease = (() => {
    if (!releaseDate) return '—';
    const date = new Date(releaseDate);
    return Number.isNaN(date.getTime())
      ? '—'
      : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  })();

  const getStatusColor = (status) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'upcoming':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'inactive':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  // Backend may return `genre` (string) or `genres` (array) — normalise to array
  const genres = Array.isArray(movie?.genres)
    ? movie.genres
    : movie?.genre
    ? [movie.genre]
    : [];

  return (
    <div className="overflow-hidden rounded-[28px] border border-[#E6DFD3] bg-white shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lift">
      {/* Movie Poster */}
      <div className="relative flex h-64 items-center justify-center bg-[#F5F0E7]">
        {posterUrl && !imageError ? (
          <img
            src={posterUrl}
            alt={`${title} poster`}
            className="w-full h-full object-cover"
            onError={() => setImageError(true)}
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-muted-foreground">
            <Icon name="Film" size={48} className="mb-2 opacity-50" />
            <span className="text-sm">No poster available</span>
          </div>
        )}
        
        {/* Status Badge */}
        <div className="absolute top-3 right-3">
          <span className={`rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ${getStatusColor(status)}`}>
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </span>
        </div>
      </div>

      {/* Movie Details */}
      <div className="p-5">
        <div className="mb-3">
          <h3 className="mb-1 line-clamp-2 text-lg font-semibold tracking-tight text-[#111111]">
            {title}
          </h3>
          <p className="text-sm text-muted-foreground">Released: {formattedRelease}</p>
        </div>

        {/* Genres */}
        <div className="flex flex-wrap gap-1 mb-3">
          {genres.slice(0, 3).map((genre) => (
            <span
              key={genre}
              className="rounded-full bg-[#EEE7FB] px-2.5 py-1 text-[11px] font-medium text-[#6D4EDB]"
            >
              {genre}
            </span>
          ))}
          {genres.length > 3 && (
            <span className="px-2 py-1 text-xs bg-muted text-muted-foreground rounded">
              +{genres.length - 3} more
            </span>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 mb-4 text-sm">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8A7F6F]">Budget</p>
            <p className="font-medium text-foreground">{formatCurrency(budget)}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8A7F6F]">Duration</p>
            <p className="font-medium text-foreground">{duration ? `${duration} min` : '—'}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8A7F6F]">Exhibitors</p>
            <p className="font-medium text-foreground flex items-center gap-1">
              <Icon name="Building2" size={14} />
              {exhibitorCount}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8A7F6F]">Collections</p>
            <p className="font-medium text-foreground">{formatCurrency(totalCollections)}</p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onEdit(movie)}
            iconName="Edit"
            iconPosition="left"
            className="flex-1"
          >
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onViewCollections(id)}
            iconName="BarChart3"
            iconPosition="left"
            className="flex-1"
          >
            Collections
          </Button>
        </div>
      </div>
    </div>
  );
};

export default MovieCard;
