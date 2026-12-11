import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getMovies,
  getMyEntries,
  getEntryPrefill,
  submitEntry,
  uploadEntrySlip,
} from '../../utils/api';
import { ENTRY_LANGUAGES, getEntryStrings } from '../../i18n/entryTranslations';
import RoleBasedNavigation from '../../components/ui/RoleBasedNavigation';
import Button from '../../components/ui/Button';
import Icon from '../../components/AppIcon';

const SHOWS = ['morning', 'matinee', 'first', 'second'];

const today = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

const fieldClass = 'app-input mt-1.5 h-12 text-base';

const statusClass = (status) => {
  if (status === 'approved') return 'bg-[#E6F7EE] text-[#157A4B]';
  if (status === 'rejected') return 'bg-[#FFF1EE] text-[#A3231B]';
  return 'bg-[#FDF0DC] text-[#A96A18]';
};

const EntryPage = () => {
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

  return (
    <div className="min-h-screen bg-[#F6F2EA]">
      <RoleBasedNavigation userRole="exhibitor" />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="app-label">Exhibitor workspace</p>
            <h1 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[#111111]">{t.title}</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#7D7263]">{t.subtitle}</p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-[#E2D9CB] bg-white p-1">
            {ENTRY_LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => changeLang(l.code)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  lang === l.code ? 'bg-[#111111] text-white' : 'text-[#6B6257] hover:text-[#111111]'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </header>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <section className="app-card p-5 sm:p-7">
            <div className="flex items-center gap-3">
              <span className="app-icon-tile bg-[#FFE1DB] text-[#C92A20]">
                <Icon name="ClipboardList" size={19} />
              </span>
              <div>
                <p className="app-label">Daily submission</p>
                <h2 className="mt-1 text-lg font-bold text-[#111111]">Log a show</h2>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="app-label" htmlFor="movie">{t.movie}</label>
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
                  <label className="app-label" htmlFor="date">{t.date}</label>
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
                  <label className="app-label" htmlFor="show">{t.show}</label>
                  <select id="show" className={fieldClass} value={form.show} onChange={(e) => setField('show', e.target.value)}>
                    {SHOWS.map((s) => (
                      <option key={s} value={s}>{t.shows[s]}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="app-label" htmlFor="price">{t.ticketPrice}</label>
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
                  <label className="app-label" htmlFor="tickets">{t.ticketsSold}</label>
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
                <label className="app-label" htmlFor="slip">{t.slip}</label>
                <input
                  id="slip"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="mt-1.5 w-full rounded-2xl border border-dashed border-[#E2D9CB] bg-[#FBF8F2] px-4 py-3 text-sm text-[#6B6257] file:mr-3 file:rounded-full file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#111111]"
                  onChange={(e) => setSlipFile(e.target.files?.[0] || null)}
                />
                <p className="mt-1.5 text-xs text-[#8A7F6F]">{t.slipHint}</p>
              </div>

              {error && <p className="rounded-2xl border border-[#FFC4B8] bg-[#FFF1EE] px-4 py-3 text-sm text-[#A3231B]">{error}</p>}
              {message && <p className="rounded-2xl border border-[#C9EBD9] bg-[#E6F7EE] px-4 py-3 text-sm text-[#157A4B]">{message}</p>}

              <Button type="submit" size="lg" fullWidth disabled={saving} loading={saving}>
                <Icon name="Send" size={17} />
                {saving ? t.submitting : t.submit}
              </Button>
            </form>
          </section>

          <aside className="space-y-4">
            <div className="rounded-[28px] border border-[#D8CCFF] bg-[#EEE8FF] p-5">
              <div className="flex items-center justify-between">
                <p className="app-label text-[#6454D8]">Today</p>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-[#6454D8]">
                  <Icon name="CalendarDays" size={16} />
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-[20px] bg-white/70 p-3">
                  <p className="text-2xl font-bold tracking-tight text-[#111111]">{summary.count}</p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#5D4F9C]">Entries</p>
                </div>
                <div className="rounded-[20px] bg-white/70 p-3">
                  <p className="text-2xl font-bold tracking-tight text-[#111111]">{summary.tickets}</p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#5D4F9C]">Tickets</p>
                </div>
              </div>
            </div>

            <div className="app-card p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="app-label">Log</p>
                  <h2 className="mt-1.5 text-lg font-bold text-[#111111]">{t.today}</h2>
                </div>
                <span className="app-pill text-xs">
                  {summary.count} · {summary.tickets}
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
                {entries.length === 0 && (
                  <p className="rounded-[20px] border border-[#EDE7DC] bg-[#FBF8F2] px-4 py-4 text-sm text-[#8A7F6F]">{t.noEntries}</p>
                )}
                {entries.map((entry) => (
                  <div key={entry._id} className="rounded-[20px] border border-[#EDE7DC] bg-[#FBF8F2] px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#111111]">{entry.movie_id}</p>
                        <p className="mt-0.5 text-xs text-[#8A7F6F]">
                          {new Date(entry.date).toLocaleDateString('en-IN')} · {t.shows[entry.show]}
                        </p>
                        <p className="mt-0.5 text-xs text-[#8A7F6F]">₹{entry.ticket_price} × {entry.tickets_sold}</p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] ${statusClass(entry.status)}`}>
                        {t.status[entry.status] || entry.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap gap-2 border-t border-[#EDE7DC] pt-4">
                <Link to="/exhibitor/dashboard" className="app-pill text-xs">
                  <Icon name="ArrowRight" size={13} />
                  {t.dashboard}
                </Link>
                <Link to="/pricing" className="app-pill text-xs">
                  <Icon name="Receipt" size={13} />
                  Pricing
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default EntryPage;
