import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import RoleBasedNavigation from '../../components/ui/RoleBasedNavigation';
import Button from '../../components/ui/Button';
import Icon from '../../components/AppIcon';
import {
  getFounderTenants,
  getFounderProjection,
  getFounderTrends,
  getMeta,
  onboardDistributor,
  resetTenantAdminPassword,
} from '../../utils/api';

const formatINR = (value) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);

const PIE_COLORS = ['#FF4B3E', '#A78BFA', '#22AD6B', '#E9A93C', '#9275F6', '#FF8270', '#4CC88A', '#F2C97F'];
const axisTick = { fontSize: 11, fill: '#8A7F6F' };
const tooltipStyle = {
  borderRadius: 16,
  border: '1px solid #E6DFD3',
  boxShadow: '0 18px 40px -24px rgba(17,17,17,0.22)',
  fontSize: 12,
};

const emptyOnboarding = {
  name: '',
  slug: '',
  admin_name: '',
  admin_email: '',
  phone: '',
  is_demo: true,
  fee_per_ticket: '0.49',
  cap_enabled: false,
  cap_per_movie: '199999',
  run_ended_idle_days: '7',
};

const shortName = (name = '') => (name.length > 16 ? `${name.slice(0, 15)}…` : name);

const CredentialsPanel = ({ credentials, title = 'Credentials' }) => {
  const [copied, setCopied] = useState(false);
  if (!credentials) return null;
  const lines = [
    `Login: ${credentials.login_url}`,
    `Organisation slug: ${credentials.organisation_slug}`,
    `Email: ${credentials.email}`,
    credentials.temp_password ? `Temporary password: ${credentials.temp_password}` : null,
  ].filter(Boolean);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-[24px] border border-[#C9EBD9] bg-[#E6F7EE] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#0F5E3A]">{title}</p>
          <dl className="mt-3 space-y-2 text-sm text-[#157A4B]">
            {[
              ['Login URL', credentials.login_url, 'break-all'],
              ['Organisation slug', credentials.organisation_slug, 'font-mono'],
              ['Email', credentials.email, 'break-all'],
              ['Temporary password', credentials.temp_password || 'Emailed — regenerate if it did not arrive', 'font-mono'],
              ['Email delivery', credentials.email_sent ? 'Sent' : `Not sent (${credentials.email_reason || 'not configured'})`, ''],
            ].map(([label, value, extra]) => (
              <div key={label} className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
                <dt className="w-40 shrink-0 text-xs font-medium uppercase tracking-[0.1em] text-[#1E9E63]">{label}</dt>
                <dd className={`break-words ${extra}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <button
          type="button"
          onClick={copy}
          className="shrink-0 rounded-full border border-[#B9EBCE] bg-white px-3 py-1.5 text-xs font-semibold text-[#157A4B]"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {!credentials.email_sent && (
        <p className="mt-3 rounded-2xl bg-white/70 px-3 py-2 text-xs leading-relaxed text-[#157A4B]">
          Email is not configured on this deployment. Share the credentials manually or configure SMTP / SendGrid.
        </p>
      )}
    </div>
  );
};

const FounderDashboard = () => {
  const [data, setData] = useState({ tenants: [], totals: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [projection, setProjection] = useState(null);
  const [trends, setTrends] = useState([]);
  const [assumptions, setAssumptions] = useState({
    activeTenants: '',
    averageMoviesPerTenant: '',
    averageTicketsPerMovie: '',
    feePerTicket: '0.49',
    capEnabled: false,
    capPerMovie: '199999',
  });

  const [onboardOpen, setOnboardOpen] = useState(false);
  const [onboardForm, setOnboardForm] = useState(emptyOnboarding);
  const [onboardBusy, setOnboardBusy] = useState(false);
  const [onboardError, setOnboardError] = useState('');
  const [onboardResult, setOnboardResult] = useState(null);

  const [resettingId, setResettingId] = useState('');
  const [resetResult, setResetResult] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const payload = await getFounderTenants();
      setData({ tenants: payload.tenants || [], totals: payload.totals || {} });
    } catch (err) {
      setError(err.message || 'Could not load tenants');
    } finally {
      setLoading(false);
    }
  };

  const loadTrends = async () => {
    try {
      const payload = await getFounderTrends({ days: 30 });
      setTrends(payload.series || []);
    } catch {
      setTrends([]);
    }
  };

  const runProjection = async () => {
    const params = {};
    Object.entries(assumptions).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) params[key] = value;
    });
    try {
      setProjection(await getFounderProjection(params));
    } catch (err) {
      setError(err.message || 'Could not build projection');
    }
  };

  useEffect(() => {
    load();
    loadTrends();
    runProjection();
    getMeta()
      .then((meta) =>
        setOnboardForm((prev) => ({
          ...prev,
          is_demo: Boolean(meta.demo_mode),
          fee_per_ticket: String(meta.platform_fee_per_ticket || prev.fee_per_ticket),
        }))
      )
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOnboardChange = (event) => {
    const { name, value, type, checked } = event.target;
    setOnboardForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const submitOnboarding = async (event) => {
    event.preventDefault();
    setOnboardError('');
    setOnboardBusy(true);
    try {
      const response = await onboardDistributor({
        name: onboardForm.name.trim(),
        slug: onboardForm.slug.trim() || undefined,
        admin_name: onboardForm.admin_name.trim() || undefined,
        admin_email: onboardForm.admin_email.trim(),
        phone: onboardForm.phone.trim() || undefined,
        is_demo: onboardForm.is_demo,
        billing_config: {
          fee_per_ticket: Number(onboardForm.fee_per_ticket),
          cap_enabled: onboardForm.cap_enabled,
          cap_per_movie: Number(onboardForm.cap_per_movie),
          run_ended_idle_days: Number(onboardForm.run_ended_idle_days),
        },
      });
      setOnboardResult(response);
      await load();
      await loadTrends();
      await runProjection();
    } catch (err) {
      setOnboardError(err.message || 'Could not onboard distributor');
    } finally {
      setOnboardBusy(false);
    }
  };

  const closeOnboarding = () => {
    setOnboardOpen(false);
    setOnboardResult(null);
    setOnboardError('');
    setOnboardForm(emptyOnboarding);
  };

  const handleReset = async (tenant) => {
    const confirmed = window.confirm(
      `Regenerate the administrator password for ${tenant.name}? Their current session will be signed out.`
    );
    if (!confirmed) return;
    setResettingId(tenant.id);
    setError('');
    try {
      const response = await resetTenantAdminPassword(tenant.id);
      setResetResult({ tenant: tenant.name, credentials: response.credentials });
      await load();
    } catch (err) {
      setError(err.message || 'Could not reset password');
    } finally {
      setResettingId('');
    }
  };

  const exportCSV = () => {
    const header = ['Distributor', 'Status', 'Admin', 'Admin email', 'Active movies', 'Tickets logged', 'Fee accrued', 'Caps hit'];
    const rows = data.tenants.map((t) => [
      t.name,
      t.status,
      t.adminName,
      t.adminEmail,
      t.activeMovies,
      t.ticketsLogged,
      t.feeAccrued,
      t.capTriggers,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `founder-tenants-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const totals = data.totals || {};
  const chartTenants = data.tenants.map((tenant) => ({
    name: shortName(tenant.name),
    tickets: tenant.ticketsLogged,
    fee: Number(tenant.feeAccrued.toFixed(2)),
  }));
  const feeShare = data.tenants
    .filter((tenant) => tenant.feeAccrued > 0)
    .map((tenant) => ({ name: tenant.name, value: Number(tenant.feeAccrued.toFixed(2)) }));
  const scenarioChart = ['conservative', 'realistic', 'optimistic'].map((key) => ({
    name: key.charAt(0).toUpperCase() + key.slice(1),
    revenue: projection?.[key]?.revenue || 0,
  }));

  const kpis = [
    { label: 'Distributors', value: totals.tenants, icon: 'Building2', tone: 'bg-[#FFE1DB] text-[#C92A20]' },
    { label: 'Active movies', value: totals.activeMovies, icon: 'Film', tone: 'bg-[#EAE4FF] text-[#6454D8]' },
    { label: 'Verified tickets', value: totals.ticketsLogged, icon: 'Ticket', tone: 'bg-[#DDF5E6] text-[#157A4B]' },
    { label: 'Fee accrued', value: formatINR(totals.feeAccrued), icon: 'IndianRupee', tone: 'bg-[#FDF0DC] text-[#A96A18]' },
    { label: 'Cap triggers', value: totals.capTriggers, icon: 'ShieldAlert', tone: 'bg-[#F5F0E7] text-[#5D5448]' },
  ];

  return (
    <div className="min-h-screen bg-[#F6F2EA]">
      <RoleBasedNavigation userRole="founder" />

      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="app-label">Founder desk</p>
            <h1 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[#111111]">Platform overview</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#7D7263]">
              Onboard distributors, watch the billing meter and keep every tenant’s books clean.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setOnboardOpen(true)}>
              <Icon name="Plus" size={16} />
              Onboard distributor
            </Button>
            <Button variant="outline" onClick={exportCSV}>
              <Icon name="Download" size={16} />
              Export CSV
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                load();
                loadTrends();
                runProjection();
              }}
            >
              <Icon name="RefreshCw" size={16} />
              Refresh
            </Button>
          </div>
        </header>

        <div className="mt-5 flex flex-wrap items-start gap-3 rounded-[24px] border border-[#D8CCFF] bg-[#EEE8FF] px-4 py-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#6454D8]">
            <Icon name="Lock" size={16} />
          </span>
          <p className="max-w-4xl text-sm leading-relaxed text-[#5D4F9C]">
            Billing and usage counts only. Gross collections, theatre identity and agreement terms are hidden by design.
          </p>
        </div>

        {error && (
          <p className="mt-4 rounded-2xl border border-[#FFC4B8] bg-[#FFF1EE] px-4 py-3 text-sm text-[#A3231B]">{error}</p>
        )}

        {resetResult && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[#111111]">Password regenerated for {resetResult.tenant}</p>
              <button onClick={() => setResetResult(null)} className="text-xs font-medium text-[#8A7F6F] underline">
                Dismiss
              </button>
            </div>
            <CredentialsPanel credentials={resetResult.credentials} title="New administrator credentials" />
          </div>
        )}

        <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {kpis.map((kpi) => (
            <div key={kpi.label} className="app-card p-5">
              <span className={`app-icon-tile ${kpi.tone}`}>
                <Icon name={kpi.icon} size={19} />
              </span>
              <p className="app-label mt-5">{kpi.label}</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-[#111111]">{loading ? '…' : kpi.value ?? 0}</p>
            </div>
          ))}
        </section>

        <section className="mt-5 grid gap-5 lg:grid-cols-3">
          <div className="app-card p-5 lg:col-span-2 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="app-label">Last 30 days</p>
                <h2 className="mt-2 text-lg font-bold text-[#111111]">Verified tickets</h2>
                <p className="mt-1 text-sm text-[#8A7F6F]">Approved and adjustment entries across all distributors.</p>
              </div>
              <span className="app-pill text-xs">
                <span className="h-2 w-2 rounded-full bg-[#FF4B3E]" />
                Ticket flow
              </span>
            </div>
            <div className="mt-5 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trends} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ticketsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF4B3E" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#FF4B3E" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6DFD3" vertical={false} />
                  <XAxis dataKey="date" tick={axisTick} tickFormatter={(value) => value.slice(5)} axisLine={false} tickLine={false} />
                  <YAxis tick={axisTick} allowDecimals={false} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(value) => [Number(value).toLocaleString('en-IN'), 'Tickets']} />
                  <Area type="monotone" dataKey="tickets" stroke="#FF4B3E" strokeWidth={2.5} fill="url(#ticketsFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="app-card p-5 sm:p-6">
            <p className="app-label">Distribution</p>
            <h2 className="mt-2 text-lg font-bold text-[#111111]">Fee share</h2>
            <p className="mt-1 text-sm text-[#8A7F6F]">Accrued platform fee by distributor.</p>
            {feeShare.length === 0 ? (
              <p className="mt-16 text-center text-sm text-[#A79B88]">No billable fees yet.</p>
            ) : (
              <>
                <div className="mt-3 h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={feeShare} dataKey="value" nameKey="name" innerRadius={52} outerRadius={82} paddingAngle={3}>
                        {feeShare.map((entry, index) => (
                          <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} formatter={(value) => formatINR(value)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-3 space-y-2 text-xs text-[#6B6257]">
                  {feeShare.slice(0, 6).map((entry, index) => (
                    <li key={entry.name} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[index % PIE_COLORS.length] }}
                        />
                        <span className="truncate">{entry.name}</span>
                      </span>
                      <span className="font-semibold text-[#111111]">{formatINR(entry.value)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>

        <section className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="app-card p-5 sm:p-6">
            <p className="app-label">Volume</p>
            <h2 className="mt-2 text-lg font-bold text-[#111111]">Tickets by distributor</h2>
            <p className="mt-1 text-sm text-[#8A7F6F]">Total verified tickets logged.</p>
            <div className="mt-5 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartTenants} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6DFD3" vertical={false} />
                  <XAxis dataKey="name" tick={axisTick} interval={0} axisLine={false} tickLine={false} />
                  <YAxis tick={axisTick} allowDecimals={false} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(value) => [Number(value).toLocaleString('en-IN'), 'Tickets']} />
                  <Bar dataKey="tickets" fill="#A78BFA" radius={[10, 10, 0, 0]} maxBarSize={46} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="app-card p-5 sm:p-6">
            <p className="app-label">Planning</p>
            <h2 className="mt-2 text-lg font-bold text-[#111111]">Projection scenarios</h2>
            <p className="mt-1 text-sm text-[#8A7F6F]">Planning estimate, not a forecast.</p>
            <div className="mt-5 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scenarioChart} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6DFD3" vertical={false} />
                  <XAxis dataKey="name" tick={axisTick} axisLine={false} tickLine={false} />
                  <YAxis tick={axisTick} tickFormatter={(value) => `₹${Math.round(value / 1000)}k`} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(value) => formatINR(value)} />
                  <Bar dataKey="revenue" fill="#22AD6B" radius={[10, 10, 0, 0]} maxBarSize={56} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        <section className="app-card mt-5 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDE7DC] px-5 py-4 sm:px-6">
            <div>
              <p className="app-label">Tenants</p>
              <h2 className="mt-1.5 text-lg font-bold text-[#111111]">Distributors</h2>
              <p className="mt-1 text-sm text-[#8A7F6F]">Onboard, inspect usage and regenerate administrator access.</p>
            </div>
            <Button size="sm" onClick={() => setOnboardOpen(true)}>
              <Icon name="Plus" size={15} />
              Onboard
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="app-thead">
                <tr>
                  <th className="px-5 py-3 font-semibold">Distributor</th>
                  <th className="px-5 py-3 font-semibold">Administrator</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Movies</th>
                  <th className="px-5 py-3 text-right font-semibold">Tickets</th>
                  <th className="px-5 py-3 text-right font-semibold">Fee</th>
                  <th className="px-5 py-3 text-right font-semibold">Caps</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {data.tenants.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-5 py-8 text-center text-[#8A7F6F]">
                      {loading ? 'Loading…' : 'No distributors yet. Onboard the first one.'}
                    </td>
                  </tr>
                )}
                {data.tenants.map((tenant) => (
                  <tr key={tenant.id} className="transition-colors hover:bg-[#FBF8F2]">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-[#111111]">{tenant.name}</p>
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-[#3F3A32]">{tenant.adminName || '—'}</p>
                      <p className="text-xs text-[#8A7F6F]">{tenant.adminEmail || 'No admin'}</p>
                      {tenant.adminMustChangePassword && (
                        <span className="mt-1 inline-block rounded-full bg-[#FDF0DC] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#A96A18]">
                          Temporary password
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 capitalize">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F7EE] px-2.5 py-1 text-xs font-medium capitalize text-[#157A4B]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#1E9E63]" />
                        {tenant.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right text-[#5D5448]">{tenant.activeMovies}</td>
                    <td className="px-5 py-3 text-right text-[#5D5448]">{tenant.ticketsLogged}</td>
                    <td className="px-5 py-3 text-right font-medium text-[#111111]">{formatINR(tenant.feeAccrued)}</td>
                    <td className="px-5 py-3 text-right text-[#5D5448]">{tenant.capTriggers}</td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => handleReset(tenant)}
                        disabled={resettingId === tenant.id || !tenant.adminEmail}
                        className="rounded-full border border-[#E2D9CB] bg-white px-3 py-1.5 text-xs font-semibold text-[#3F3A32] transition-colors hover:border-[#111111] hover:text-[#111111] disabled:opacity-50"
                      >
                        {resettingId === tenant.id ? 'Generating…' : 'Regenerate password'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="app-card p-5 sm:p-6">
            <p className="app-label">Assumptions</p>
            <h2 className="mt-2 text-lg font-bold text-[#111111]">Revenue projection</h2>
            <p className="mt-1 text-sm text-[#8A7F6F]">Illustrative scenarios. Edit the assumptions and recalculate.</p>

            <div className="mt-5 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              {[
                ['activeTenants', 'Active distributors'],
                ['averageMoviesPerTenant', 'Movies / distributor'],
                ['averageTicketsPerMovie', 'Tickets / movie'],
                ['feePerTicket', 'Fee per ticket (₹)'],
                ['capPerMovie', 'Cap per movie (₹)'],
              ].map(([key, label]) => (
                <label key={key} className="block">
                  <span className="app-label">{label}</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="app-input mt-1.5"
                    value={assumptions[key]}
                    onChange={(e) => setAssumptions((prev) => ({ ...prev, [key]: e.target.value }))}
                    placeholder="auto"
                  />
                </label>
              ))}
              <label className="flex items-center gap-2 self-end pb-3">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-[#E2D9CB] accent-[#111111]"
                  checked={assumptions.capEnabled}
                  onChange={(e) => setAssumptions((prev) => ({ ...prev, capEnabled: e.target.checked }))}
                />
                <span className="text-[#5D5448]">Cap enabled</span>
              </label>
            </div>

            <Button variant="secondary" fullWidth className="mt-4" onClick={runProjection}>
              <Icon name="Calculator" size={16} />
              Recalculate
            </Button>
          </div>

          <div className="app-card p-5 sm:p-6">
            <p className="app-label">Scenarios</p>
            <h2 className="mt-2 text-lg font-bold text-[#111111]">Revenue bands</h2>
            <div className="mt-5 space-y-3">
              {['conservative', 'realistic', 'optimistic'].map((key) => {
                const row = projection?.[key];
                return (
                  <div key={key} className="flex items-center justify-between rounded-[20px] border border-[#EDE7DC] bg-[#FBF8F2] px-4 py-3.5">
                    <div>
                      <p className="text-sm font-semibold capitalize text-[#111111]">{key}</p>
                      <p className="text-xs text-[#8A7F6F]">
                        {row ? `${row.tickets.toLocaleString('en-IN')} tickets` : '—'}
                      </p>
                    </div>
                    <p className="text-lg font-bold text-[#111111]">{row ? formatINR(row.revenue) : '—'}</p>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[#8A7F6F]">
              Projection is a planning aid, not a forecast. Platform fees are subject to applicable tax.
            </p>
          </div>
        </section>
      </main>

      {onboardOpen && (
        <div className="fixed inset-0 z-[1300] flex items-start justify-center overflow-y-auto bg-[#111111]/40 p-4 backdrop-blur-sm">
          <div className="my-8 w-full max-w-3xl rounded-[32px] border border-[#E6DFD3] bg-white p-5 shadow-lift sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="app-label">New tenant</p>
                <h2 className="mt-2 text-xl font-bold tracking-tight text-[#111111]">Onboard a distributor</h2>
                <p className="mt-1 text-sm leading-relaxed text-[#7D7263]">
                  Creates the tenant and its administrator, then emails demo credentials. The admin can change the password after first sign-in.
                </p>
              </div>
              <button
                onClick={closeOnboarding}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E2D9CB] text-[#6B6257] hover:border-[#111111] hover:text-[#111111]"
                aria-label="Close onboarding"
              >
                <Icon name="X" size={17} />
              </button>
            </div>

            {onboardResult ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-[24px] border border-[#EDE7DC] bg-[#FBF8F2] p-4 text-sm text-[#5D5448]">
                  <p className="font-semibold text-[#111111]">{onboardResult.organisation?.name}</p>
                  <p className="mt-1">
                    Tenant slug: <span className="font-mono text-[#3F3A32]">{onboardResult.organisation?.slug}</span> ·{' '}
                    {onboardResult.organisation?.is_demo ? 'Demo tenant' : 'Live tenant'}
                  </p>
                </div>
                <CredentialsPanel credentials={onboardResult.credentials} title="Distributor demo credentials" />
                <Button fullWidth onClick={closeOnboarding}>
                  Done
                </Button>
              </div>
            ) : (
              <form onSubmit={submitOnboarding} className="mt-5 space-y-4">
                {onboardError && (
                  <p className="rounded-2xl border border-[#FFC4B8] bg-[#FFF1EE] px-4 py-3 text-sm text-[#A3231B]">{onboardError}</p>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  {[
                    ['name', 'Distributor name *', 'Kaveri Pictures', 'text', true],
                    ['slug', 'Slug (auto if empty)', 'kaveri-pictures', 'text', false],
                    ['admin_name', 'Administrator name', 'Defaults to distributor name', 'text', false],
                    ['admin_email', 'Administrator email *', 'admin@distributor.com', 'email', true],
                    ['phone', 'Phone', 'Optional', 'text', false],
                    ['fee_per_ticket', 'Fee per ticket (₹)', '', 'number', false],
                    ['cap_per_movie', 'Cap per movie (₹)', '', 'number', false],
                    ['run_ended_idle_days', 'Idle days before run ends', '', 'number', false],
                  ].map(([name, label, placeholder, type, required]) => (
                    <label key={name} className="block">
                      <span className="app-label">{label}</span>
                      <input
                        name={name}
                        type={type}
                        required={required}
                        min={type === 'number' ? '0' : undefined}
                        step={name === 'fee_per_ticket' ? '0.01' : undefined}
                        value={onboardForm[name]}
                        onChange={handleOnboardChange}
                        className={`app-input mt-1.5 ${name === 'slug' ? 'font-mono' : ''}`}
                        placeholder={placeholder}
                      />
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap gap-5 rounded-[20px] border border-[#EDE7DC] bg-[#FBF8F2] px-4 py-3 text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      name="cap_enabled"
                      className="h-4 w-4 rounded border-[#E2D9CB] accent-[#111111]"
                      checked={onboardForm.cap_enabled}
                      onChange={handleOnboardChange}
                    />
                    <span className="text-[#5D5448]">Enable fee cap</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      name="is_demo"
                      className="h-4 w-4 rounded border-[#E2D9CB] accent-[#111111]"
                      checked={onboardForm.is_demo}
                      onChange={handleOnboardChange}
                    />
                    <span className="text-[#5D5448]">Demo tenant (shows DEMO DATA badge)</span>
                  </label>
                </div>
                <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                  <Button type="button" variant="outline" onClick={closeOnboarding}>
                    Cancel
                  </Button>
                  <Button type="submit" fullWidth loading={onboardBusy}>
                    <Icon name="UserPlus" size={16} />
                    {onboardBusy ? 'Onboarding…' : 'Create tenant & email credentials'}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default FounderDashboard;
