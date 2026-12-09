import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { getReviewEntries, approveEntry, rejectEntry } from '../../utils/api';
import roleHome from '../../utils/roleHome';

const statusStyles = {
  pending: 'bg-amber-100 text-amber-700',
  approved: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700',
  adjustment: 'bg-sky-100 text-sky-700',
};

const AdminEntryReview = () => {
  const { userInfo } = useSelector((state) => state.auth);
  const role = userInfo?.user?.role || userInfo?.role;
  const canDecide = role === 'admin';

  const [status, setStatus] = useState('pending');
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = async (nextStatus = status) => {
    setLoading(true);
    setError('');
    try {
      const data = await getReviewEntries({ status: nextStatus, limit: 100 });
      setEntries(data.entries || []);
    } catch (err) {
      setError(err.message || 'Could not load entries');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(status);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const handleApprove = async (entry) => {
    if (!canDecide) return;
    setBusyId(entry._id);
    setError('');
    try {
      await approveEntry(entry._id);
      setEntries((prev) => prev.filter((row) => row._id !== entry._id));
    } catch (err) {
      setError(err.message || 'Could not approve entry');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (entry) => {
    if (!canDecide) return;
    const reason = window.prompt('Why is this entry being rejected?');
    if (!reason || !reason.trim()) return;
    setBusyId(entry._id);
    setError('');
    try {
      await rejectEntry(entry._id, reason.trim());
      setEntries((prev) => prev.filter((row) => row._id !== entry._id));
    } catch (err) {
      setError(err.message || 'Could not reject entry');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Verified Books</p>
            <h1 className="text-xl font-semibold text-slate-900">Entry review</h1>
          </div>
          <Link to={roleHome(userInfo)} className="text-sm text-slate-600 underline">
            Back to dashboard
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-6">
        <div className="flex flex-wrap items-center gap-2">
          {['pending', 'approved', 'rejected', 'adjustment', 'all'].map((value) => (
            <button
              key={value}
              onClick={() => setStatus(value)}
              className={`rounded-full px-3 py-1 text-sm font-medium capitalize ${
                status === value ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'
              }`}
            >
              {value}
            </button>
          ))}
          <button onClick={() => load(status)} className="ml-auto text-sm text-slate-600 underline">
            Refresh
          </button>
        </div>

        {!canDecide && (
          <p className="mt-4 rounded-lg bg-sky-50 px-4 py-3 text-sm text-sky-800">
            You have read-only access. Approve and reject actions require an Admin.
          </p>
        )}
        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Theatre</th>
                  <th className="px-4 py-3">Movie</th>
                  <th className="px-4 py-3">Show</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Tickets</th>
                  <th className="px-4 py-3">Flags</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                      Loading…
                    </td>
                  </tr>
                )}
                {!loading && entries.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                      Nothing in this queue.
                    </td>
                  </tr>
                )}
                {entries.map((entry) => (
                  <tr key={entry._id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{entry.theatre_id?.name || 'Theatre'}</p>
                      <p className="text-xs text-slate-500">{entry.theatre_id?.theater_location || ''}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{entry.movie_id}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {new Date(entry.date).toLocaleDateString('en-IN')} · {entry.show}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">₹{entry.ticket_price}</td>
                    <td className="px-4 py-3 text-right font-medium text-slate-900">{entry.tickets_sold}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {(entry.flags || []).length === 0 && <span className="text-xs text-slate-400">—</span>}
                        {(entry.flags || []).map((flag) => (
                          <span key={flag} className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                            {flag}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${statusStyles[entry.status] || 'bg-slate-100 text-slate-600'}`}>
                        {entry.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {canDecide && entry.status === 'pending' ? (
                        <div className="flex justify-end gap-2">
                          <button
                            disabled={busyId === entry._id}
                            onClick={() => handleApprove(entry)}
                            className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-60"
                          >
                            Approve
                          </button>
                          <button
                            disabled={busyId === entry._id}
                            onClick={() => handleReject(entry)}
                            className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-red-600 ring-1 ring-red-200 disabled:opacity-60"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="block text-right text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="mt-4 text-xs text-slate-500">
          Approving locks an entry for billing. Corrections create a linked adjustment so the original is never overwritten.
        </p>
      </main>
    </div>
  );
};

export default AdminEntryReview;
