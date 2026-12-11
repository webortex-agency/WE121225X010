import { useState } from 'react';
import Button from '../../../components/ui/Button';
import Icon from '../../../components/AppIcon';

const ExhibitorCard = ({ exhibitor, onEdit, onDelete, onViewDetails }) => {
  const [showMoreActions, setShowMoreActions] = useState(false);

  const id = exhibitor?._id || exhibitor?.exhibitor_id || exhibitor?.id;
  const name = exhibitor?.name || exhibitor?.exhibitorName || 'Unnamed exhibitor';
  const status = (exhibitor?.status || 'active').toLowerCase();
  const location =
    exhibitor?.theater_location || exhibitor?.location || exhibitor?.cinemaName || '—';
  const contactPerson = exhibitor?.contactPerson || '—';
  const email = exhibitor?.email || '—';
  const phone = exhibitor?.phone || exhibitor?.contact || '—';
  const activeMovies =
    exhibitor?.activeMovies ?? exhibitor?.active_movies ?? exhibitor?.movies?.length ?? 0;
  const totalCollections =
    Number(exhibitor?.totalCollections ?? exhibitor?.total_collections) || 0;

  const formatCurrency = (value) => {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return '—';
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`;
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
    return `₹${amount.toLocaleString('en-IN')}`;
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'suspended':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'inactive':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const handleMoreActions = (action) => {
    setShowMoreActions(false);
    switch (action) {
      case 'credentials':
        console.log('View login credentials for:', name);
        break;
      case 'password':
        console.log('Generate new password for:', name);
        break;
      case 'collections':
        console.log('View collections history for:', name);
        break;
      case 'toggle':
        console.log('Toggle status for:', name);
        break;
      default:
        break;
    }
  };

  return (
    <div className="overflow-hidden rounded-[28px] border border-[#E6DFD3] bg-white shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lift">
      {/* Header */}
      <div className="border-b border-[#EFE8DD] p-5">
        <div className="flex items-start justify-between mb-2">
          <h3 className="line-clamp-1 text-lg font-semibold tracking-tight text-[#111111]">
            {name}
          </h3>
          <span className={`rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ${getStatusColor(status)}`}>
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </span>
        </div>
        <p className="text-sm text-muted-foreground line-clamp-1">{location}</p>
      </div>

      {/* Body */}
      <div className="space-y-3 p-5">
        {exhibitor?.contactPerson && (
          <div className="flex items-center gap-2">
            <Icon name="User" size={14} className="text-muted-foreground flex-shrink-0" />
            <span className="text-sm text-muted-foreground line-clamp-1">{contactPerson}</span>
          </div>
        )}

        {/* Email */}
        <div className="flex items-center gap-2">
          <Icon name="Mail" size={14} className="text-muted-foreground flex-shrink-0" />
          <a 
            href={`mailto:${email}`}
            className="text-sm text-primary hover:text-primary/80 line-clamp-1"
          >
            {email}
          </a>
        </div>

        {/* Phone */}
        <div className="flex items-center gap-2">
          <Icon name="Phone" size={14} className="text-muted-foreground flex-shrink-0" />
          <a 
            href={`tel:${phone}`}
            className="text-sm text-primary hover:text-primary/80"
          >
            {phone}
          </a>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 border-t border-[#EFE8DD] pt-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8A7F6F]">Active Movies</p>
            <p className="text-sm font-medium text-foreground flex items-center gap-1">
              <Icon name="Film" size={12} />
              {activeMovies}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8A7F6F]">Total Collections</p>
            <p className="text-sm font-medium text-foreground">
              {formatCurrency(totalCollections)}
            </p>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="border-t border-[#EFE8DD] bg-[#FBF8F2] p-4">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onViewDetails(id)}
            iconName="Eye"
            className="flex-1"
          >
            Details
          </Button>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => onEdit(exhibitor)}
            iconName="Edit"
            className="flex-1"
          >
            Edit
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onDelete(exhibitor)}
            iconName="Trash2"
            className="text-destructive hover:text-destructive"
          >
            Delete
          </Button>

          {/* More Actions Dropdown */}
          <div className="relative">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowMoreActions(!showMoreActions)}
              iconName="MoreVertical"
            />
            
            {showMoreActions && (
              <div className="absolute right-0 top-full z-10 mt-2 w-52 overflow-hidden rounded-2xl border border-[#E6DFD3] bg-white shadow-lift">
                <div className="py-1">
                  <button
                    onClick={() => handleMoreActions('credentials')}
                    className="w-full px-3 py-2 text-left text-sm text-foreground hover:bg-muted flex items-center gap-2"
                  >
                    <Icon name="Key" size={14} />
                    View Login Credentials
                  </button>
                  <button
                    onClick={() => handleMoreActions('password')}
                    className="w-full px-3 py-2 text-left text-sm text-foreground hover:bg-muted flex items-center gap-2"
                  >
                    <Icon name="RefreshCw" size={14} />
                    Generate New Password
                  </button>
                  <button
                    onClick={() => handleMoreActions('collections')}
                    className="w-full px-3 py-2 text-left text-sm text-foreground hover:bg-muted flex items-center gap-2"
                  >
                    <Icon name="BarChart3" size={14} />
                    View Collections History
                  </button>
                  <button
                    onClick={() => handleMoreActions('toggle')}
                    className="w-full px-3 py-2 text-left text-sm text-foreground hover:bg-muted flex items-center gap-2"
                  >
                    <Icon name="ToggleLeft" size={14} />
                    {status === 'active' ? 'Suspend' : 'Activate'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Click outside to close dropdown */}
      {showMoreActions && (
        <div 
          className="fixed inset-0 z-0" 
          onClick={() => setShowMoreActions(false)}
        />
      )}
    </div>
  );
};

export default ExhibitorCard;
