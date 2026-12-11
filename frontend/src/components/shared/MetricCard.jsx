import { useState } from 'react';
import Icon from '../AppIcon';
import Button from '../ui/Button';

const MetricCard = ({ 
  title, 
  value, 
  change, 
  changeType = 'neutral', 
  icon, 
  iconColor = 'bg-primary', 
  loading = false,
  onClick,
  className = ''
}) => {
  const [isHovered, setIsHovered] = useState(false);

  const getChangeColor = (type) => {
    switch (type) {
      case 'positive':
        return 'text-success';
      case 'negative':
        return 'text-destructive';
      case 'warning':
        return 'text-warning';
      case 'link':
        return 'text-primary hover:text-primary/80';
      default:
        return 'text-muted-foreground';
    }
  };

  const getChangeIcon = (type) => {
    switch (type) {
      case 'positive':
        return 'TrendingUp';
      case 'negative':
        return 'TrendingDown';
      case 'warning':
        return 'AlertTriangle';
      case 'link':
        return 'ExternalLink';
      default:
        return null;
    }
  };

  const cardContent = (
    <div 
      className={`rounded-[28px] border border-[#E6DFD3] bg-white p-5 shadow-card transition-all duration-200 ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#111111]/20 hover:shadow-lift' : ''
      } ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="mb-4 flex items-start justify-between">
        <div className="flex-1">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8A7F6F]">
            {title}
          </h3>
          {loading ? (
            <div className="mt-2 flex items-center gap-2">
              <Icon name="Loader2" size={16} className="animate-spin text-[#8A7F6F]" />
              <span className="text-[#8A7F6F]">Loading…</span>
            </div>
          ) : (
            <p className="mt-2 text-2xl font-bold tracking-tight text-[#111111]">
              {value}
            </p>
          )}
        </div>
        
        <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${iconColor} transition-transform duration-200 ${
          isHovered && onClick ? 'scale-110' : ''
        }`}>
          <Icon name={icon} size={22} className="text-white" />
        </div>
      </div>

      {change && (
        <div className="flex items-center gap-2">
          {getChangeIcon(changeType) && (
            <Icon 
              name={getChangeIcon(changeType)} 
              size={14} 
              className={getChangeColor(changeType)} 
            />
          )}
          <span className={`text-sm font-medium ${getChangeColor(changeType)}`}>
            {change}
          </span>
        </div>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button onClick={onClick} className="w-full text-left">
        {cardContent}
      </button>
    );
  }

  return cardContent;
};

export default MetricCard;
