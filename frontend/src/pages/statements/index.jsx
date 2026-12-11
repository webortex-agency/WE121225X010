import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import RoleBasedNavigation from '../../components/ui/RoleBasedNavigation';
import Button from '../../components/ui/Button';
import Icon from '../../components/AppIcon';
import { listStatements, downloadStatementPDF } from '../../utils/api';

const StatementsPage = () => {
  const navigate = useNavigate();
  const [statements, setStatements] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  useEffect(() => {
    document.title = 'Statements — MEDMS';
    fetchStatements();
  }, []);

  const fetchStatements = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await listStatements();
      setStatements(data.statements || data || []);
    } catch {
      setError('Failed to load statements. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownload = async (statement) => {
    setDownloadingId(statement._id || statement.id);
    try {
      await downloadStatementPDF(
        statement._id || statement.id,
        `statement-${statement.movie_id || 'export'}.pdf`
      );
    } catch {
      // Browser may block the pop-up; the user can retry.
    } finally {
      setDownloadingId(null);
    }
  };

  const getStatusBadge = (status) => {
    const map = {
      draft: 'bg-[#F5F0E7] text-[#6B6257]',
      generated: 'bg-[#EAE4FF] text-[#6454D8]',
      approved: 'bg-[#E6F7EE] text-[#157A4B]',
      rejected: 'bg-[#FFF1EE] text-[#A3231B]',
    };
    return map[status] || map.draft;
  };

  const formatCurrency = (amount) =>
    amount != null
      ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount)
      : '—';

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <div className="min-h-screen bg-[#F6F2EA]">
      <RoleBasedNavigation userRole="admin" />

      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="app-label">Closed books</p>
            <h1 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[#111111]">Closing statements</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#7D7263]">
              View and download every generated closing statement.
            </p>
          </div>
          <Button onClick={() => navigate('/closing-statement-generation')} iconName="Plus" iconPosition="left">
            Generate statement
          </Button>
        </header>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {[
            ['Statements', statements.length, 'FileText', 'bg-[#FFE1DB] text-[#C92A20]'],
            ['Approved', statements.filter((s) => s.status === 'approved').length, 'BadgeCheck', 'bg-[#E6F7EE] text-[#157A4B]'],
            ['Drafts', statements.filter((s) => !s.status || s.status === 'draft').length, 'PencilLine', 'bg-[#EAE4FF] text-[#6454D8]'],
          ].map(([label, value, icon, tone]) => (
            <div key={label} className="app-card flex items-center gap-4 p-5">
              <span className={`app-icon-tile ${tone}`}><Icon name={icon} size={19} /></span>
              <div>
                <p className="app-label">{label}</p>
                <p className="text-2xl font-bold text-[#111111]">{value}</p>
              </div>
            </div>
          ))}
        </div>

        <section className="mt-5">
          {isLoading ? (
            <div className="app-card flex items-center justify-center py-24 text-[#8A7F6F]">
              <Icon name="Loader2" size={24} className="mr-3 animate-spin" />
              Loading statements…
            </div>
          ) : error ? (
            <div className="app-card flex flex-col items-center justify-center gap-4 py-24">
              <Icon name="AlertCircle" size={40} className="text-[#F0382B]" />
              <p className="text-[#8A7F6F]">{error}</p>
              <Button variant="outline" onClick={fetchStatements}>Retry</Button>
            </div>
          ) : statements.length === 0 ? (
            <div className="app-card flex flex-col items-center justify-center gap-4 py-24 text-center">
              <Icon name="FileText" size={48} className="text-[#B3A794]" />
              <div>
                <p className="font-semibold text-[#111111]">No statements yet</p>
                <p className="mt-1 text-sm text-[#8A7F6F]">Generate your first closing statement to see it here.</p>
              </div>
              <Button onClick={() => navigate('/closing-statement-generation')}>Generate statement</Button>
            </div>
          ) : (
            <div className="app-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="app-thead">
                    <tr>
                      <th className="p-4 text-left font-semibold">Movie</th>
                      <th className="p-4 text-left font-semibold">Exhibitor</th>
                      <th className="p-4 text-left font-semibold">Period</th>
                      <th className="p-4 text-right font-semibold">Gross</th>
                      <th className="p-4 text-right font-semibold">Net</th>
                      <th className="p-4 text-center font-semibold">Status</th>
                      <th className="p-4 text-center font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EAE0]">
                    {statements.map((stmt, idx) => {
                      const id = stmt._id || stmt.id;
                      const isDownloading = downloadingId === id;
                      return (
                        <tr key={id || idx} className="transition-colors hover:bg-[#FBF8F2]">
                          <td className="p-4 font-semibold text-[#111111]">{stmt.movie_name || stmt.movie_id || '—'}</td>
                          <td className="p-4 text-[#6B6257]">{stmt.exhibitor_name || stmt.theater_name || '—'}</td>
                          <td className="whitespace-nowrap p-4 text-[#6B6257]">
                            {formatDate(stmt.start_date)} – {formatDate(stmt.end_date)}
                          </td>
                          <td className="p-4 text-right text-[#3F3A32]">{formatCurrency(stmt.total_gross || stmt.gross_collection)}</td>
                          <td className="p-4 text-right font-semibold text-[#111111]">{formatCurrency(stmt.total_net || stmt.net_collection)}</td>
                          <td className="p-4 text-center">
                            <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium capitalize ${getStatusBadge(stmt.status)}`}>
                              {stmt.status || 'draft'}
                            </span>
                          </td>
                          <td className="p-4 text-center">
                            <button
                              onClick={() => handleDownload(stmt)}
                              disabled={isDownloading}
                              title="Download PDF"
                              className="flex h-8 w-8 items-center justify-center rounded-full text-[#8A7F6F] hover:bg-[#F5F0E7] hover:text-[#111111] disabled:opacity-50 mx-auto"
                            >
                              {isDownloading ? <Icon name="Loader2" size={16} className="animate-spin" /> : <Icon name="Download" size={16} />}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default StatementsPage;
