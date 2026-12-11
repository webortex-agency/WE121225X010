import { useState } from 'react';
import Icon from '../../../components/AppIcon';

const statusConfig = {
  pending: { className: 'bg-[#FDF0DC] text-[#A96A18]', icon: 'Clock', label: 'Pending' },
  submitted: { className: 'bg-[#FDF0DC] text-[#A96A18]', icon: 'Clock', label: 'Pending' },
  approved: { className: 'bg-[#E6F7EE] text-[#157A4B]', icon: 'CheckCircle2', label: 'Approved' },
  rejected: { className: 'bg-[#FFF1EE] text-[#A3231B]', icon: 'XCircle', label: 'Rejected' },
};

const formatCurrency = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount || 0);

const formatDate = (dateString) => {
  if (!dateString) return '—';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const RecentCollectionsTable = ({ collections = [], onApprove, onReject, onView }) => {
  const [sortConfig, setSortConfig] = useState({ key: 'date', direction: 'desc' });

  const sortedCollections = [...collections].sort((a, b) => {
    if (sortConfig.key === 'amount') {
      return sortConfig.direction === 'asc' ? (a.amount || 0) - (b.amount || 0) : (b.amount || 0) - (a.amount || 0);
    }
    if (sortConfig.key === 'date') {
      return sortConfig.direction === 'asc'
        ? new Date(a.date || 0) - new Date(b.date || 0)
        : new Date(b.date || 0) - new Date(a.date || 0);
    }
    return 0;
  });

  const handleSort = (key) => {
    setSortConfig({
      key,
      direction: sortConfig.key === key && sortConfig.direction === 'asc' ? 'desc' : 'asc',
    });
  };

  return (
    <div className="app-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDE7DC] px-5 py-4 sm:px-6">
        <div>
          <p className="app-label">Review queue</p>
          <h3 className="mt-1.5 text-lg font-bold text-[#111111]">Recent entries</h3>
          <p className="mt-1 text-sm text-[#8A7F6F]">Latest submissions requiring review.</p>
        </div>
        <span className="app-pill text-xs">
          <Icon name="Inbox" size={14} />
          {collections.length} recent
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="app-thead">
            <tr>
              <th className="px-5 py-3 text-left font-semibold sm:px-6">Entry</th>
              <th className="px-5 py-3 text-left font-semibold sm:px-6">Exhibitor</th>
              <th className="px-5 py-3 text-left font-semibold sm:px-6">Movie</th>
              <th className="cursor-pointer px-5 py-3 text-left font-semibold sm:px-6" onClick={() => handleSort('date')}>
                <span className="flex items-center gap-1">
                  Date
                  <Icon name="ArrowUpDown" size={13} />
                </span>
              </th>
              <th className="cursor-pointer px-5 py-3 text-right font-semibold sm:px-6" onClick={() => handleSort('amount')}>
                <span className="flex items-center justify-end gap-1">
                  Amount
                  <Icon name="ArrowUpDown" size={13} />
                </span>
              </th>
              <th className="px-5 py-3 text-center font-semibold sm:px-6">Status</th>
              <th className="px-5 py-3 text-right font-semibold sm:px-6">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0EAE0]">
            {sortedCollections.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-10 text-center text-sm text-[#8A7F6F]">
                  No recent submissions. You are all caught up.
                </td>
              </tr>
            )}
            {sortedCollections.map((collection) => {
              const status = statusConfig[collection.status] || statusConfig.pending;
              return (
                <tr key={collection.id} className="transition-colors hover:bg-[#FBF8F2]">
                  <td className="whitespace-nowrap px-5 py-4 sm:px-6">
                    <span className="font-mono text-xs font-medium text-[#5D5448]">
                      {String(collection.id || '').slice(-8)}
                    </span>
                  </td>
                  <td className="px-5 py-4 sm:px-6">
                    <div className="text-sm font-medium text-[#111111]">{collection.theater}</div>
                    <div className="text-xs text-[#8A7F6F]">{collection.location || '—'}</div>
                  </td>
                  <td className="px-5 py-4 text-sm font-medium text-[#111111] sm:px-6">{collection.movie || '—'}</td>
                  <td className="whitespace-nowrap px-5 py-4 text-sm text-[#5D5448] sm:px-6">{formatDate(collection.date)}</td>
                  <td className="whitespace-nowrap px-5 py-4 text-right text-sm font-semibold text-[#111111] sm:px-6">
                    {formatCurrency(collection.amount)}
                  </td>
                  <td className="px-5 py-4 text-center sm:px-6">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${status.className}`}>
                      <Icon name={status.icon} size={12} />
                      {status.label}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right sm:px-6">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onView?.(collection.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-[#8A7F6F] transition-colors hover:bg-[#F5F0E7] hover:text-[#111111]"
                        aria-label="View entry"
                      >
                        <Icon name="Eye" size={16} />
                      </button>
                      {collection.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onApprove?.(collection.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E6F7EE] text-[#157A4B] transition-colors hover:bg-[#DDF5E6]"
                            aria-label="Approve entry"
                          >
                            <Icon name="Check" size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onReject?.(collection.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF1EE] text-[#A3231B] transition-colors hover:bg-[#FFE1DB]"
                            aria-label="Reject entry"
                          >
                            <Icon name="X" size={16} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-[#EDE7DC] bg-[#FBF8F2] px-5 py-3.5 sm:px-6">
        <p className="text-xs text-[#8A7F6F]">Showing {sortedCollections.length} recent submissions</p>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D9CB] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#111111]"
        >
          View all
          <Icon name="ArrowRight" size={13} />
        </button>
      </div>
    </div>
  );
};

export default RecentCollectionsTable;
