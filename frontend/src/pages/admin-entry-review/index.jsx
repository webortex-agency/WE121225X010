import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { getReviewEntries, approveEntry, rejectEntry } from '../../utils/api';
import RoleBasedNavigation from '../../components/ui/RoleBasedNavigation';
import Button from '../../components/ui/Button';
import Icon from '../../components/AppIcon';

const statusStyles = {
  pending: 'bg-[#FDF0DC] text-[#A96A18]',
  approved: 'bg-[#E6F7EE] text-[#157A4B]',
  rejected: 'bg-[#FFF1EE] text-[#A3231B]',
  adjustment: 'bg-[#EAE4FF] text-[#6454D8]',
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
    <div className="min-h-screen bg-[#F6F2EA]">
      <RoleBasedNavigation userRole={role || 'admin'} />

      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="app-label">Verified books</p>
            <h1 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[#111111]">Entry review</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#7D7263]">
              Approve or reject submissions before they reach the billing meter.
            </p>
          </div>
          <Button variant="outline" onClick={() => load(status)}>
            <Icon name="RefreshCw" size={16} />
            Refresh
          </Button>
        </header>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {['pending', 'approved', 'rejected', 'adjustment', 'all'].map((value) => (
            <button
              key={value}
              onClick={() => setStatus(value)}
              className={`rounded-full px-4 py-2 text-sm font-medium capitalize transition-colors ${
                status === value
                  ? 'bg-[#111111] text-white'
                  : 'border border-[#E2D9CB] bg-white text-[#6B6257] hover:border-[#111111] hover:text-[#111111]'
              }`}
            >
              {value}
            </button>
          ))}
          <span className="app-pill ml-auto h-10 text-xs">
            <Icon name="Inbox" size={14} />
            {entries.length} entries
          </span>
        </div>

        {!canDecide && (
          <p className="mt-4 rounded-2xl border border-[#D8CCFF] bg-[#EEE8FF] px-4 py-3 text-sm text-[#5D4F9C]">
            You have read-only access. Approve and reject actions require an Admin.
          </p>
        )}
        {error && (
          <p className="mt-4 rounded-2xl border border-[#FFC4B8] bg-[#FFF1EE] px-4 py-3 text-sm text-[#A3231B]">{error}</p>
        )}

        <div className="app-card mt-5 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="app-thead">
                <tr>
                  <th className="px-4 py-3 font-semibold">Theatre</th>
                  <th className="px-4 py-3 font-semibold">Movie</th>
                  <th className="px-4 py-3 font-semibold">Show</th>
                  <th className="px-4 py-3 text-right font-semibold">Price</th>
                  <th className="px-4 py-3 text-right font-semibold">Tickets</th>
                  <th className="px-4 py-3 font-semibold">Flags</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {loading && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-[#8A7F6F]">Loading…</td>
                  </tr>
                )}
                {!loading && entries.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-[#8A7F6F]">Nothing in this queue.</td>
                  </tr>
                )}
                {entries.map((entry) => (
                  <tr key={entry._id} className="transition-colors hover:bg-[#FBF8F2]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#111111]">{entry.theatre_id?.name || 'Theatre'}</p>
                      <p className="text-xs text-[#8A7F6F]">{entry.theatre_id?.theater_location || ''}</p>
                    </td>
                    <td className="px-4 py-3 text-[#3F3A32]">{entry.movie_id}</td>
                    <td className="px-4 py-3 text-[#6B6257]">
                      {new Date(entry.date).toLocaleDateString('en-IN')} · {entry.show}
                    </td>
                    <td className="px-4 py-3 text-right text-[#3F3A32]">₹{entry.ticket_price}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#111111]">{entry.tickets_sold}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {(entry.flags || []).length === 0 && <span className="text-xs text-[#B3A794]">—</span>}
                        {(entry.flags || []).map((flag) => (
                          <span key={flag} className="rounded-full bg-[#F5F0E7] px-2 py-0.5 text-[11px] font-medium text-[#6B6257]">
                            {flag}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${statusStyles[entry.status] || 'bg-[#F5F0E7] text-[#6B6257]'}`}>
                        {entry.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {canDecide && entry.status === 'pending' ? (
                        <div className="flex justify-end gap-2">
                          <button
                            disabled={busyId === entry._id}
                            onClick={() => handleApprove(entry)}
                            className="rounded-full bg-[#1E9E63] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                          >
                            Approve
                          </button>
                          <button
                            disabled={busyId === entry._id}
                            onClick={() => handleReject(entry)}
                            className="rounded-full border border-[#FFC4B8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#A3231B] disabled:opacity-60"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="block text-right text-xs text-[#B3A794]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-[#8A7F6F]">
          Approving locks an entry for billing. Corrections create a linked adjustment so the original is never overwritten.
        </p>
      </main>
    </div>
  );
};

export default AdminEntryReview;
