import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import RoleBasedNavigation from '../../../components/ui/RoleBasedNavigation';
import SearchInterface from '../../../components/ui/SearchInterface';
import Button from '../../../components/ui/Button';
import Icon from '../../../components/AppIcon';
import ExhibitorCard from '../components/ExhibitorCard';
import ExhibitorFormModal from '../components/ExhibitorFormModal';
import ConfirmDeleteDialog from '../components/ConfirmDeleteDialog';
import {
  selectFilteredExhibitors,
  selectExhibitorsLoading,
  selectExhibitorsFilter,
  setFilter,
  deleteExhibitorThunk,
  fetchExhibitors
} from '../../../store/exhibitorsSlice';

const ExhibitorsManagement = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const exhibitors = useSelector(selectFilteredExhibitors);
  const loading = useSelector(selectExhibitorsLoading);
  const filter = useSelector(selectExhibitorsFilter);
  
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingExhibitor, setEditingExhibitor] = useState(null);
  const [deletingExhibitor, setDeletingExhibitor] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 9; // 3x3 grid

  // Load exhibitors from backend on mount
  useEffect(() => {
    dispatch(fetchExhibitors());
  }, [dispatch]);

  // Calculate pagination
  const totalPages = Math.ceil(exhibitors.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedExhibitors = exhibitors.slice(startIndex, startIndex + itemsPerPage);

  // Reset to first page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [filter]);

  const handleFilterChange = (newFilter) => {
    dispatch(setFilter(newFilter));
  };

  const handleStatusFilter = (status) => {
    handleFilterChange({ status });
  };

  const handleSearch = (search) => {
    handleFilterChange({ search });
  };

  const handleAddExhibitor = () => {
    setEditingExhibitor(null);
    setShowAddModal(true);
  };

  const handleEditExhibitor = (exhibitor) => {
    setEditingExhibitor(exhibitor);
    setShowAddModal(true);
  };

  const handleDeleteExhibitor = (exhibitor) => {
    setDeletingExhibitor(exhibitor);
  };

  const handleConfirmDelete = async () => {
    if (deletingExhibitor) {
      await dispatch(deleteExhibitorThunk(deletingExhibitor._id || deletingExhibitor.exhibitor_id || deletingExhibitor.id));
      setDeletingExhibitor(null);
    }
  };

  const handleViewDetails = (exhibitorId) => {
    navigate(`/admin/exhibitors/${exhibitorId}`);
  };

  const handleCloseModal = () => {
    setShowAddModal(false);
    setEditingExhibitor(null);
  };

  const handleCloseDeleteDialog = () => {
    setDeletingExhibitor(null);
  };

  const statusOptions = [
    { value: 'all', label: 'All Status' },
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
    { value: 'suspended', label: 'Suspended' }
  ];

  const sortOptions = [
    { value: 'recent', label: 'Recently Added' },
    { value: 'name_asc', label: 'Name (A-Z)' },
    { value: 'collections_desc', label: 'Collections (High to Low)' },
    { value: 'location', label: 'Location' }
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Icon name="Loader2" size={48} className="animate-spin text-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Loading exhibitors...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <RoleBasedNavigation userRole="admin" />
      {/* <QuickActionToolbar userRole="admin" /> */}
      
      <div className="main-content">
        <div className="content-container">
          <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="app-label">Network</p>
              <h1 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[#111111]">Exhibitors</h1>
              <p className="mt-2 text-sm text-[#7D7263]">Manage theatre networks and exhibitor accounts.</p>
            </div>
            <Button onClick={handleAddExhibitor} iconName="Plus" iconPosition="left">
              Add new exhibitor
            </Button>
          </div>

          <div className="app-card mb-6 p-4 sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-2">
                {statusOptions.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => handleStatusFilter(option.value)}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                      filter.status === option.value
                        ? 'bg-[#111111] text-white'
                        : 'bg-[#F5F0E7] text-[#6B6257] hover:bg-[#EFE9DE]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <select
                  className="h-11 rounded-full border border-[#E2D9CB] bg-white px-4 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
                  value={filter.sort || 'recent'}
                  onChange={(e) => handleFilterChange({ sort: e.target.value })}
                >
                  {sortOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <div className="w-full sm:w-72">
                  <SearchInterface placeholder="Search exhibitors…" onSearch={handleSearch} />
                </div>
              </div>
            </div>
          </div>

          {/* Exhibitors Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-6">
            {paginatedExhibitors.map((exhibitor, index) => (
              <ExhibitorCard
                key={exhibitor._id || exhibitor.exhibitor_id || exhibitor.id || index}
                exhibitor={exhibitor}
                onEdit={handleEditExhibitor}
                onDelete={handleDeleteExhibitor}
                onViewDetails={handleViewDetails}
              />
            ))}
          </div>

          {/* Empty State */}
          {paginatedExhibitors.length === 0 && (
            <div className="text-center py-12">
              <Icon name="Building2" size={48} className="mx-auto mb-4 text-muted-foreground opacity-50" />
              <h3 className="text-lg font-medium text-foreground mb-2">No exhibitors found</h3>
              <p className="text-muted-foreground mb-4">
                {exhibitors.length === 0 
                  ? "Get started by adding your first exhibitor"
                  : "Try adjusting your filters to see more results"
                }
              </p>
              {exhibitors.length === 0 && (
                <Button onClick={handleAddExhibitor} iconName="Plus" iconPosition="left">
                  Add New Exhibitor
                </Button>
              )}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Showing {startIndex + 1} to {Math.min(startIndex + itemsPerPage, exhibitors.length)} of {exhibitors.length} exhibitors
              </p>
              
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  iconName="ChevronLeft"
                >
                  Previous
                </Button>
                
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                    <button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      className={`px-3 py-1.5 text-sm font-medium rounded transition-colors ${
                        currentPage === page
                          ? 'bg-primary text-white'
                          : 'text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      {page}
                    </button>
                  ))}
                </div>
                
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
                  iconName="ChevronRight"
                  iconPosition="right"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Exhibitor Modal */}
      {showAddModal && (
        <ExhibitorFormModal
          exhibitor={editingExhibitor}
          onClose={handleCloseModal}
        />
      )}

      {/* Delete Confirmation Dialog */}
      {deletingExhibitor && (
        <ConfirmDeleteDialog
          exhibitor={deletingExhibitor}
          onConfirm={handleConfirmDelete}
          onClose={handleCloseDeleteDialog}
        />
      )}
    </div>
  );
};

export default ExhibitorsManagement;
