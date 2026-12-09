import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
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
import { logout } from '../../store/authSlice';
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

const cardClass = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const PIE_COLORS = ['#059669', '#0ea5e9', '#f59e0b', '#8b5cf6', '#ef4444', '#14b8a6', '#6366f1', '#ec4899'];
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
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-emerald-900">{title}</p>
          <dl className="mt-2 space-y-1 text-sm text-emerald-950">
            <div className="flex gap-2">
              <dt className="w-36 shrink-0 text-emerald-700">Login URL</dt>
              <dd className="break-all">{credentials.login_url}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-36 shrink-0 text-emerald-700">Organisation slug</dt>
              <dd className="font-mono">{credentials.organisation_slug}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-36 shrink-0 text-emerald-700">Email</dt>
              <dd className="break-all">{credentials.email}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-36 shrink-0 text-emerald-700">Temporary password</dt>
              <dd className="font-mono">
                {credentials.temp_password || 'Emailed — regenerate if it did not arrive'}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-36 shrink-0 text-emerald-700">Email delivery</dt>
              <dd>{credentials.email_sent ? 'Sent' : `Not sent (${credentials.email_reason || 'not configured'})`}</dd>
            </div>
          </dl>
        </div>
        <button onClick={copy} className="rounded-lg border border-emerald-300 bg-white px-3 py-1 text-xs font-semibold text-emerald-800">
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {!credentials.email_sent && (
        <p className="mt-3 text-xs text-emerald-800">
          Email is not configured on this deployment. Share the credentials manually or configure SMTP / SendGrid.
        </p>
      )}
    </div>
  );
};

const FounderDashboard = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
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

  const handleLogout = () => {
    dispatch(logout());
    navigate('/');
  };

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

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Founder desk</p>
            <h1 className="text-xl font-semibold text-slate-900">Platform overview & onboarding</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button
              onClick={() => setOnboardOpen(true)}
              className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700"
            >
              Onboard distributor
            </button>
            <button onClick={exportCSV} className="rounded-lg border border-slate-300 px-3 py-2 text-slate-700 hover:bg-slate-50">
              Export CSV
            </button>
            <button onClick={() => { load(); loadTrends(); runProjection(); }} className="rounded-lg border border-slate-300 px-3 py-2 text-slate-700 hover:bg-slate-50">
              Refresh
            </button>
            <button onClick={() => navigate('/account/password')} className="rounded-lg border border-slate-300 px-3 py-2 text-slate-700 hover:bg-slate-50">
              Password
            </button>
            <button onClick={handleLogout} className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-50">
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-6">
        <p className="text-sm text-slate-600">
          Billing and usage counts only. Gross collections, theatre identity and agreement terms are hidden by design.
        </p>

        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

        {resetResult && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-900">Password regenerated for {resetResult.tenant}</p>
              <button onClick={() => setResetResult(null)} className="text-xs text-slate-500 underline">
                Dismiss
              </button>
            </div>
            <CredentialsPanel credentials={resetResult.credentials} title="New administrator credentials" />
          </div>
        )}

        <section className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ['Distributors', totals.tenants],
            ['Active movies', totals.activeMovies],
            ['Verified tickets', totals.ticketsLogged],
            ['Fee accrued', formatINR(totals.feeAccrued)],
            ['Cap triggers', totals.capTriggers],
          ].map(([label, value]) => (
            <div key={label} className={cardClass}>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{loading ? '…' : value ?? 0}</p>
            </div>
          ))}
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-3">
          <div className={`${cardClass} lg:col-span-2`}>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-slate-900">Verified tickets — last 30 days</h2>
                <p className="text-sm text-slate-500">Approved and adjustment entries across all distributors.</p>
              </div>
            </div>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trends} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ticketsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(value) => value.slice(5)} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip formatter={(value) => [Number(value).toLocaleString('en-IN'), 'Tickets']} />
                  <Area type="monotone" dataKey="tickets" stroke="#059669" strokeWidth={2} fill="url(#ticketsFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className={cardClass}>
            <h2 className="font-semibold text-slate-900">Fee share</h2>
            <p className="text-sm text-slate-500">Accrued platform fee by distributor.</p>
            {feeShare.length === 0 ? (
              <p className="mt-16 text-center text-sm text-slate-400">No billable fees yet.</p>
            ) : (
              <>
                <div className="mt-3 h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={feeShare} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>
                        {feeShare.map((entry, index) => (
                          <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => formatINR(value)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-2 space-y-1 text-xs text-slate-600">
                  {feeShare.slice(0, 6).map((entry, index) => (
                    <li key={entry.name} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[index % PIE_COLORS.length] }}
                        />
                        <span className="truncate">{entry.name}</span>
                      </span>
                      <span className="font-medium text-slate-900">{formatINR(entry.value)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className={cardClass}>
            <h2 className="font-semibold text-slate-900">Tickets by distributor</h2>
            <p className="text-sm text-slate-500">Total verified tickets logged.</p>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartTenants} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip formatter={(value) => [Number(value).toLocaleString('en-IN'), 'Tickets']} />
                  <Bar dataKey="tickets" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className={cardClass}>
            <h2 className="font-semibold text-slate-900">Projection scenarios</h2>
            <p className="text-sm text-slate-500">Planning estimate, not a forecast.</p>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scenarioChart} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(value) => `₹${Math.round(value / 1000)}k`} />
                  <Tooltip formatter={(value) => formatINR(value)} />
                  <Bar dataKey="revenue" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-semibold text-slate-900">Distributors</h2>
              <p className="text-sm text-slate-500">Onboard, inspect usage and regenerate administrator access.</p>
            </div>
            <button
              onClick={() => setOnboardOpen(true)}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Onboard distributor
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Distributor</th>
                  <th className="px-5 py-3">Administrator</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Movies</th>
                  <th className="px-5 py-3 text-right">Tickets</th>
                  <th className="px-5 py-3 text-right">Fee</th>
                  <th className="px-5 py-3 text-right">Caps</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.tenants.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-5 py-6 text-center text-slate-500">
                      {loading ? 'Loading…' : 'No distributors yet. Onboard the first one.'}
                    </td>
                  </tr>
                )}
                {data.tenants.map((tenant) => (
                  <tr key={tenant.id}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{tenant.name}</p>
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-slate-800">{tenant.adminName || '—'}</p>
                      <p className="text-xs text-slate-500">{tenant.adminEmail || 'No admin'}</p>
                      {tenant.adminMustChangePassword && (
                        <span className="mt-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800">
                          Temporary password
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 capitalize text-slate-600">{tenant.status}</td>
                    <td className="px-5 py-3 text-right text-slate-700">{tenant.activeMovies}</td>
                    <td className="px-5 py-3 text-right text-slate-700">{tenant.ticketsLogged}</td>
                    <td className="px-5 py-3 text-right text-slate-700">{formatINR(tenant.feeAccrued)}</td>
                    <td className="px-5 py-3 text-right text-slate-700">{tenant.capTriggers}</td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => handleReset(tenant)}
                        disabled={resettingId === tenant.id || !tenant.adminEmail}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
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

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className={cardClass}>
            <h2 className="font-semibold text-slate-900">Revenue projection</h2>
            <p className="mt-1 text-sm text-slate-500">Illustrative scenarios. Edit the assumptions and recalculate.</p>

            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              {[
                ['activeTenants', 'Active distributors'],
                ['averageMoviesPerTenant', 'Movies / distributor'],
                ['averageTicketsPerMovie', 'Tickets / movie'],
                ['feePerTicket', 'Fee per ticket (₹)'],
                ['capPerMovie', 'Cap per movie (₹)'],
              ].map(([key, label]) => (
                <label key={key} className="block">
                  <span className="text-slate-600">{label}</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    value={assumptions[key]}
                    onChange={(e) => setAssumptions((prev) => ({ ...prev, [key]: e.target.value }))}
                    placeholder="auto"
                  />
                </label>
              ))}
              <label className="flex items-center gap-2 self-end pb-2">
                <input
                  type="checkbox"
                  checked={assumptions.capEnabled}
                  onChange={(e) => setAssumptions((prev) => ({ ...prev, capEnabled: e.target.checked }))}
                />
                <span className="text-slate-600">Cap enabled</span>
              </label>
            </div>

            <button
              onClick={runProjection}
              className="mt-4 w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Recalculate
            </button>
          </div>

          <div className={cardClass}>
            <h2 className="font-semibold text-slate-900">Scenarios</h2>
            <div className="mt-4 space-y-3">
              {['conservative', 'realistic', 'optimistic'].map((key) => {
                const row = projection?.[key];
                return (
                  <div key={key} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium capitalize text-slate-900">{key}</p>
                      <p className="text-xs text-slate-500">
                        {row ? `${row.tickets.toLocaleString('en-IN')} tickets` : '—'}
                      </p>
                    </div>
                    <p className="text-lg font-semibold text-slate-900">{row ? formatINR(row.revenue) : '—'}</p>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Projection is a planning aid, not a forecast. Platform fees are subject to applicable tax.
            </p>
          </div>
        </section>
      </main>

      {onboardOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4">
          <div className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Onboard a distributor</h2>
                <p className="text-sm text-slate-500">
                  Creates the tenant and its administrator, then emails demo credentials. The admin can change the password after first sign-in.
                </p>
              </div>
              <button onClick={closeOnboarding} className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm text-slate-600">
                Close
              </button>
            </div>

            {onboardResult ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
                  <p className="font-semibold text-slate-900">{onboardResult.organisation?.name}</p>
                  <p>
                    Tenant slug: <span className="font-mono">{onboardResult.organisation?.slug}</span> ·{' '}
                    {onboardResult.organisation?.is_demo ? 'Demo tenant' : 'Live tenant'}
                  </p>
                </div>
                <CredentialsPanel credentials={onboardResult.credentials} title="Distributor demo credentials" />
                <button onClick={closeOnboarding} className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={submitOnboarding} className="mt-5 space-y-4">
                {onboardError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{onboardError}</p>}
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Distributor name *</span>
                    <input
                      name="name"
                      required
                      value={onboardForm.name}
                      onChange={handleOnboardChange}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                      placeholder="Kaveri Pictures"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Slug (auto if empty)</span>
                    <input
                      name="slug"
                      value={onboardForm.slug}
                      onChange={handleOnboardChange}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                      placeholder="kaveri-pictures"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Administrator name</span>
                    <input
                      name="admin_name"
                      value={onboardForm.admin_name}
                      onChange={handleOnboardChange}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                      placeholder="Defaults to distributor name"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Administrator email *</span>
                    <input
                      name="admin_email"
                      type="email"
                      required
                      value={onboardForm.admin_email}
                      onChange={handleOnboardChange}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                      placeholder="admin@distributor.com"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Phone</span>
                    <input
                      name="phone"
                      value={onboardForm.phone}
                      onChange={handleOnboardChange}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                      placeholder="Optional"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Fee per ticket (₹)</span>
                    <input
                      name="fee_per_ticket"
                      type="number"
                      min="0"
                      step="0.01"
                      value={onboardForm.fee_per_ticket}
                      onChange={handleOnboardChange}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Cap per movie (₹)</span>
                    <input
                      name="cap_per_movie"
                      type="number"
                      min="0"
                      value={onboardForm.cap_per_movie}
                      onChange={handleOnboardChange}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Idle days before run ends</span>
                    <input
                      name="run_ended_idle_days"
                      type="number"
                      min="1"
                      max="90"
                      value={onboardForm.run_ended_idle_days}
                      onChange={handleOnboardChange}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-5 text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      name="cap_enabled"
                      checked={onboardForm.cap_enabled}
                      onChange={handleOnboardChange}
                    />
                    <span className="text-slate-700">Enable fee cap</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      name="is_demo"
                      checked={onboardForm.is_demo}
                      onChange={handleOnboardChange}
                    />
                    <span className="text-slate-700">Demo tenant (shows DEMO DATA badge)</span>
                  </label>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={closeOnboarding} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={onboardBusy}
                    className="flex-1 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {onboardBusy ? 'Onboarding…' : 'Create tenant & email credentials'}
                  </button>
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
