import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { logout } from '../../store/authSlice';
import {
  getMovies,
  getMyEntries,
  getEntryPrefill,
  submitEntry,
  uploadEntrySlip,
} from '../../utils/api';
import { ENTRY_LANGUAGES, getEntryStrings } from '../../i18n/entryTranslations';

const SHOWS = ['morning', 'matinee', 'first', 'second'];

const today = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

const fieldClass =
  'mt-1 w-full rounded-xl border border-slate-300 bg-white px-4 py-4 text-lg text-slate-900 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200';

const EntryPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [lang, setLang] = useState(() => localStorage.getItem('entry_lang') || 'en');
  const t = getEntryStrings(lang);

  const [movies, setMovies] = useState([]);
  const [entries, setEntries] = useState([]);
  const [form, setForm] = useState({ movie_id: '', date: today(), show: 'first', ticket_price: '', tickets_sold: '' });
  const [slipFile, setSlipFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadToday = async () => {
    try {
      const data = await getMyEntries({ date: form.date });
      setEntries(data.entries || []);
    } catch {
      setEntries([]);
    }
  };

  useEffect(() => {
    getMovies()
      .then((list) => setMovies(Array.isArray(list) ? list : []))
      .catch(() => setMovies([]));
    getEntryPrefill()
      .then((prefill) =>
        setForm((prev) => ({
          ...prev,
          movie_id: prefill.movie_id || prev.movie_id,
          ticket_price: prefill.ticket_price ?? prev.ticket_price,
          show: prefill.show || prev.show,
        }))
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadToday();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.date]);

  useEffect(() => {
    localStorage.setItem('entry_lang', lang);
  }, [lang]);

  const changeLang = (code) => setLang(code);

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setMessage('');
    setError('');
  };

  const summary = useMemo(() => {
    const tickets = entries.reduce((s, e) => s + Number(e.tickets_sold || 0), 0);
    return { count: entries.length, tickets };
  }, [entries]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (!form.movie_id) return setError(t.movieError);
    if (form.ticket_price === '' || Number(form.ticket_price) < 0) return setError(t.priceError);
    if (!Number.isInteger(Number(form.tickets_sold)) || Number(form.tickets_sold) < 0) return setError(t.ticketsError);

    setSaving(true);
    try {
      const result = await submitEntry({
        movie_id: form.movie_id,
        date: form.date,
        show: form.show,
        ticket_price: Number(form.ticket_price),
        tickets_sold: Number(form.tickets_sold),
      });

      if (slipFile && result?.entry?._id) {
        await uploadEntrySlip(result.entry._id, slipFile);
      }

      setMessage(t.success);
      setSlipFile(null);
      setForm((prev) => ({ ...prev, tickets_sold: '' }));
      await loadToday();
    } catch (err) {
      setError(err.message || t.error);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    dispatch(logout());
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-md items-center justify-between px-4 py-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">MEDMS</p>
            <h1 className="text-lg font-semibold text-slate-900">{t.title}</h1>
          </div>
          <button onClick={handleLogout} className="text-sm text-slate-500 underline">
            {t.logout}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4">
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">{t.language}</span>
          <div className="flex gap-1">
            {ENTRY_LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => changeLang(l.code)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  lang === l.code ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>

        <p className="mt-4 text-sm text-slate-600">{t.subtitle}</p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <label className="text-sm font-medium text-slate-700" htmlFor="movie">
              {t.movie}
            </label>
            <select id="movie" className={fieldClass} value={form.movie_id} onChange={(e) => setField('movie_id', e.target.value)}>
              <option value="">{t.chooseMovie}</option>
              {movies.map((m) => (
                <option key={m.movie_id} value={m.movie_id}>
                  {m.title} ({m.movie_id})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-slate-700" htmlFor="date">
                {t.date}
              </label>
              <input
                id="date"
                type="date"
                className={fieldClass}
                value={form.date}
                max={today()}
                onChange={(e) => setField('date', e.target.value)}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700" htmlFor="show">
                {t.show}
              </label>
              <select id="show" className={fieldClass} value={form.show} onChange={(e) => setField('show', e.target.value)}>
                {SHOWS.map((s) => (
                  <option key={s} value={s}>
                    {t.shows[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-slate-700" htmlFor="price">
                {t.ticketPrice}
              </label>
              <input
                id="price"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                className={fieldClass}
                value={form.ticket_price}
                onChange={(e) => setField('ticket_price', e.target.value)}
                placeholder="150"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700" htmlFor="tickets">
                {t.ticketsSold}
              </label>
              <input
                id="tickets"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                className={fieldClass}
                value={form.tickets_sold}
                onChange={(e) => setField('tickets_sold', e.target.value)}
                placeholder="0"
              />
            </div>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700" htmlFor="slip">
              {t.slip}
            </label>
            <input
              id="slip"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="mt-1 w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-600"
              onChange={(e) => setSlipFile(e.target.files?.[0] || null)}
            />
            <p className="mt-1 text-xs text-slate-500">{t.slipHint}</p>
          </div>

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {message && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-emerald-600 px-4 py-4 text-base font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? t.submitting : t.submit}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">{t.today}</h2>
          <span className="text-xs text-slate-500">
            {summary.count} · {summary.tickets}
          </span>
        </div>

        <div className="mt-2 space-y-2">
          {entries.length === 0 && <p className="rounded-xl bg-white px-4 py-3 text-sm text-slate-500 ring-1 ring-slate-200">{t.noEntries}</p>}
          {entries.map((entry) => (
            <div key={entry._id} className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm ring-1 ring-slate-200">
              <div>
                <p className="font-medium text-slate-900">{entry.movie_id}</p>
                <p className="text-xs text-slate-500">
                  {new Date(entry.date).toLocaleDateString('en-IN')} · {t.shows[entry.show]} · ₹{entry.ticket_price} × {entry.tickets_sold}
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-1 text-xs font-medium ${
                  entry.status === 'approved'
                    ? 'bg-emerald-100 text-emerald-700'
                    : entry.status === 'rejected'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-amber-100 text-amber-700'
                }`}
              >
                {t.status[entry.status] || entry.status}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-8 flex justify-center gap-4 text-sm">
          <Link to="/exhibitor/dashboard" className="text-emerald-700 underline">
            {t.dashboard}
          </Link>
          <Link to="/pricing" className="text-slate-500 underline">
            Pricing
          </Link>
        </div>
      </main>
    </div>
  );
};

export default EntryPage;
