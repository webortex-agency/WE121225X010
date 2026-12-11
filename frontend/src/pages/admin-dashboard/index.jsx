import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { getAdminStats, getAllCollections } from '../../utils/api';
import RoleBasedNavigation from '../../components/ui/RoleBasedNavigation';
import Button from '../../components/ui/Button';
import Icon from '../../components/AppIcon';
import RecentCollectionsTable from './components/RecentCollectionsTable';

const formatCurrency = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount || 0);

const AdminDashboard = () => {
  const navigate = useNavigate();
  const { userInfo } = useSelector((state) => state.auth);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ total: 0, pending: 0, approved: 0, rejected: 0, totalRevenue: 0, todayCount: 0 });
  const [recentCollections, setRecentCollections] = useState([]);

  useEffect(() => {
    if (!userInfo || userInfo.user?.role !== 'admin') {
      navigate('/');
      return;
    }

    const fetchDashboardData = async () => {
      try {
        const [statsRes, collectionsRes] = await Promise.allSettled([
          getAdminStats(),
          getAllCollections({ limit: 5, page: 1 }),
        ]);

        if (statsRes.status === 'fulfilled') {
          setStats((prev) => ({ ...prev, ...statsRes.value }));
        }

        if (collectionsRes.status === 'fulfilled') {
          const mapped = (collectionsRes.value.collections || []).map((c) => ({
            id: c._id,
            theater: c.theater_name || c.exhibitor_id?.name || 'Unknown',
            location: c.exhibitor_id?.theater_location || '',
            movie: c.movie_id,
            date: c.date ? new Date(c.date).toISOString().split('T')[0] : '',
            amount: c.net_collection || 0,
            status: c.status,
          }));
          setRecentCollections(mapped);
        }
      } catch (err) {
        console.error('Failed to fetch dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [navigate, userInfo]);

  const handleApproveCollection = (collectionId) => {
    setRecentCollections((prev) =>
      prev.map((col) => (col.id === collectionId ? { ...col, status: 'approved' } : col))
    );
    setStats((prev) => ({ ...prev, pending: Math.max(0, prev.pending - 1), approved: prev.approved + 1 }));
  };

  const handleRejectCollection = (collectionId) => {
    setRecentCollections((prev) =>
      prev.map((col) => (col.id === collectionId ? { ...col, status: 'rejected' } : col))
    );
    setStats((prev) => ({ ...prev, pending: Math.max(0, prev.pending - 1), rejected: prev.rejected + 1 }));
  };

  const handleViewCollection = () => {};

  const kpis = useMemo(
    () => [
      { label: 'Pending approvals', value: stats.pending, icon: 'Clock', tone: 'bg-[#FFE1DB] text-[#C92A20]', hint: 'Awaiting verification' },
      { label: 'Approved entries', value: stats.approved, icon: 'BadgeCheck', tone: 'bg-[#DDF5E6] text-[#157A4B]', hint: 'In verified books' },
      { label: 'Verified revenue', value: formatCurrency(stats.totalRevenue), icon: 'IndianRupee', tone: 'bg-[#EAE4FF] text-[#6454D8]', hint: 'Approved collections' },
      { label: 'Entries today', value: stats.todayCount || 0, icon: 'CalendarDays', tone: 'bg-[#FDF0DC] text-[#A96A18]', hint: 'Logged since midnight' },
    ],
    [stats]
  );

  const quickLinks = [
    { title: 'Movies', description: 'Manage releases and assignments', icon: 'Film', path: '/admin/movies', tone: 'bg-[#FFE1DB] text-[#C92A20]' },
    { title: 'Exhibitors', description: 'Accounts, theatres and access', icon: 'Building2', path: '/admin/exhibitors', tone: 'bg-[#EAE4FF] text-[#6454D8]' },
    { title: 'Entry review', description: 'Approve or reject submissions', icon: 'CheckSquare', path: '/admin/entries', tone: 'bg-[#DDF5E6] text-[#157A4B]' },
    { title: 'Statements', description: 'Generated distributor books', icon: 'FileText', path: '/statements', tone: 'bg-[#FDF0DC] text-[#A96A18]' },
    { title: 'Analytics', description: 'Trends and performance', icon: 'BarChart3', path: '/admin/analytics', tone: 'bg-[#F5F0E7] text-[#5D5448]' },
    { title: 'Users', description: 'Roles and account access', icon: 'Users', path: '/admin/users', tone: 'bg-[#F8F3FF] text-[#8D63E4]' },
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F2EA]">
        <RoleBasedNavigation userRole="admin" />
        <div className="flex min-h-[70vh] items-center justify-center">
          <div className="text-center">
            <Icon name="Loader2" size={40} className="mx-auto animate-spin text-[#111111]" />
            <p className="mt-3 text-sm text-[#8A7F6F]">Loading admin dashboard…</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F2EA]">
      <RoleBasedNavigation userRole="admin" />

      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="app-label">Administrator workspace</p>
            <h1 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[#111111]">Home dashboard</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#7D7263]">
              Welcome back, {userInfo?.user?.name || 'Admin'}. Here is the current state of your distribution desk.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => navigate('/admin/entries')}>
              <Icon name="CheckSquare" size={16} />
              Review entries
            </Button>
            <Button variant="outline" onClick={() => navigate('/statements')}>
              <Icon name="FileText" size={16} />
              Statements
            </Button>
          </div>
        </header>

        <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((kpi) => (
            <div key={kpi.label} className="app-card p-5">
              <div className="flex items-start justify-between">
                <span className={`app-icon-tile ${kpi.tone}`}>
                  <Icon name={kpi.icon} size={19} />
                </span>
                <Icon name="ArrowUpRight" size={16} className="text-[#B3A794]" />
              </div>
              <p className="app-label mt-5">{kpi.label}</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-[#111111]">{kpi.value ?? 0}</p>
              <p className="mt-1 text-xs text-[#8A7F6F]">{kpi.hint}</p>
            </div>
          ))}
        </section>

        <section className="mt-6">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="app-label">Shortcuts</p>
              <h2 className="mt-1.5 text-xl font-bold tracking-tight text-[#111111]">Jump back in</h2>
            </div>
            <span className="app-pill hidden text-xs sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-[#1E9E63]" />
              Live workspace
            </span>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {quickLinks.map((link) => (
              <button
                key={link.title}
                type="button"
                onClick={() => navigate(link.path)}
                className="group flex items-center gap-4 rounded-[24px] border border-[#E6DFD3] bg-white p-4 text-left shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-[#111111]/20 hover:shadow-lift"
              >
                <span className={`app-icon-tile ${link.tone}`}>
                  <Icon name={link.icon} size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-[#111111]">{link.title}</span>
                  <span className="mt-0.5 block truncate text-xs text-[#8A7F6F]">{link.description}</span>
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E2D9CB] text-[#8A7F6F] transition-colors group-hover:border-[#111111] group-hover:text-[#111111]">
                  <Icon name="ArrowUpRight" size={15} />
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="mt-6">
          <RecentCollectionsTable
            collections={recentCollections}
            onApprove={handleApproveCollection}
            onReject={handleRejectCollection}
            onView={handleViewCollection}
          />
        </section>
      </main>
    </div>
  );
};

export default AdminDashboard;
