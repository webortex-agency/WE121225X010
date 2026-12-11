import Icon from '../../../components/AppIcon';

const MetricCard = ({ title, value, change, changeType, icon, iconColor, loading = false }) => {
  const getChangeColor = () => {
    if (changeType === 'positive') return 'text-success';
    if (changeType === 'negative') return 'text-error';
    return 'text-muted-foreground';
  };

  const getChangeIcon = () => {
    if (changeType === 'positive') return 'TrendingUp';
    if (changeType === 'negative') return 'TrendingDown';
    return 'Minus';
  };

  return (
    <div className="rounded-[28px] border border-[#E6DFD3] bg-white p-5 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lift">
      <div className="mb-4 flex items-start justify-between">
        <div className="flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8A7F6F]">
            {title}
          </p>
          {loading ? (
            <div className="mt-2 h-8 w-32 animate-pulse rounded bg-[#F5F0E7]"></div>
          ) : (
            <h3 className="mt-2 text-2xl font-bold tracking-tight text-[#111111]">
              {value}
            </h3>
          )}
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${iconColor}`}>
          <Icon name={icon} size={22} color="#FFFFFF" />
        </div>
      </div>
      {change && (
        <div className={`flex items-center gap-1 text-sm font-medium ${getChangeColor()}`}>
          <Icon name={getChangeIcon()} size={14} />
          <span>{change}</span>
        </div>
      )}
    </div>
  );
};

export default MetricCard;