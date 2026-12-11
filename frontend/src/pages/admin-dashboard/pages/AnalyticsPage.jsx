import { useState, useEffect, useCallback } from 'react';
import RoleBasedNavigation from '../../../components/ui/RoleBasedNavigation';
import Button from '../../../components/ui/Button';
import Icon from '../../../components/AppIcon';
import KPIMetrics from '../components/KPIMetrics';
import AnalyticsCharts from '../components/AnalyticsCharts';
import { getDashboardAnalytics, exportCollectionsCSV } from '../../../utils/api';

const AnalyticsPage = () => {
  const [selectedPeriod, setSelectedPeriod] = useState('thisMonth');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [metrics, setMetrics] = useState({
    totalRevenue: 0, totalCollections: 0, activeMovies: 0,
    activeExhibitors: 0, approvalRate: 0, avgCollectionValue: 0,
    pendingCount: 0, rejectedCount: 0,
  });
  const [chartData, setChartData] = useState({
    revenueTrend: [], topMovies: [], topExhibitors: [],
    statusDistribution: [], dailySummary: [],
  });

  const periodOptions = [
    { value: 'thisWeek', label: 'This Week' },
    { value: 'thisMonth', label: 'This Month' },
    { value: 'thisQuarter', label: 'This Quarter' },
    { value: 'thisYear', label: 'This Year' },
  ];

  const fetchAnalytics = useCallback(async (period) => {
    setLoading(true);
    try {
      const data = await getDashboardAnalytics({ period });
      setMetrics(data.metrics || {});
      setChartData(data.chartData || {});
    } catch (err) {
      console.error('Analytics fetch failed:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics(selectedPeriod);
  }, [selectedPeriod, fetchAnalytics]);

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      await exportCollectionsCSV({ period: selectedPeriod });
    } catch (err) {
      alert('Export failed: ' + err.message);
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Icon name="Loader2" size={48} className="animate-spin text-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Loading live analytics...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <RoleBasedNavigation userRole="admin" />

      <div className="main-content">
        <div className="content-container">
          <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="app-label">Reports</p>
              <h1 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[#111111]">Analytics & performance</h1>
              <p className="mt-2 text-sm text-[#7D7263]">Live insights from real collection data.</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="app-label sr-only" htmlFor="analytics-period">Period</label>
              <select
                id="analytics-period"
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="h-10 rounded-full border border-[#E2D9CB] bg-white px-4 text-sm font-medium text-[#111111] focus:border-[#111111] focus:outline-none"
              >
                {periodOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <button
                onClick={() => fetchAnalytics(selectedPeriod)}
                className="app-pill h-10 hover:border-[#111111]"
              >
                <Icon name="RefreshCw" size={14} />
                Refresh
              </button>
              <Button
                variant="outline"
                onClick={handleExportCSV}
                disabled={exporting}
                iconName={exporting ? 'Loader2' : 'Download'}
                iconPosition="left"
              >
                {exporting ? 'Exporting…' : 'Export CSV'}
              </Button>
            </div>
          </div>

          <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { label: 'Pending approvals', value: metrics.pendingCount, icon: 'Clock', tone: 'bg-[#FDF0DC] text-[#A96A18]' },
              { label: 'Total submitted', value: metrics.totalCollections, icon: 'FileText', tone: 'bg-[#EAE4FF] text-[#6454D8]' },
              { label: 'Approval rate', value: `${metrics.approvalRate}%`, icon: 'CheckCircle', tone: 'bg-[#DDF5E6] text-[#157A4B]' },
              { label: 'Rejected', value: metrics.rejectedCount, icon: 'XCircle', tone: 'bg-[#FFE1DB] text-[#C92A20]' },
            ].map((stat) => (
              <div key={stat.label} className="app-card flex items-center gap-3 p-4">
                <span className={`app-icon-tile ${stat.tone}`}>
                  <Icon name={stat.icon} size={18} />
                </span>
                <div>
                  <p className="app-label">{stat.label}</p>
                  <p className="text-xl font-bold text-[#111111]">{stat.value ?? 0}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mb-8">
            <KPIMetrics metrics={metrics} loading={false} />
          </div>

          <div className="mb-8">
            <AnalyticsCharts chartData={chartData} period={selectedPeriod} loading={false} />
          </div>

          {/* Export section */}
          <div className="app-card p-5 sm:p-6">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="app-label">Share</p>
                <h3 className="mt-1.5 text-lg font-bold text-[#111111]">Export & share</h3>
                <p className="mt-1 text-sm text-[#8A7F6F]">Download live collection data for the selected period.</p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" onClick={() => window.print()} iconName="Printer" iconPosition="left">
                  Print report
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsPage;
