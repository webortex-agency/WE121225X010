import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import RoleBasedNavigation from '../../../components/ui/RoleBasedNavigation';
import Icon from '../../../components/AppIcon';
import { getUsers, createUser, updateUser, toggleUserStatus, resetUserPassword, getMovies, getExhibitors } from '../../../utils/api';

const ROLES = ['admin', 'manager', 'producer', 'exhibitor'];
const ROLE_COLORS = {
  admin: 'bg-[#EAE4FF] text-[#6454D8]',
  manager: 'bg-[#FFE1DB] text-[#C92A20]',
  producer: 'bg-[#F8F3FF] text-[#8D63E4]',
  exhibitor: 'bg-[#E6F7EE] text-[#157A4B]',
};

const UserManagement = () => {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [movies, setMovies] = useState([]);
  const [exhibitors, setExhibitors] = useState([]);
  const [filterRole, setFilterRole] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [newPassword, setNewPassword] = useState(null);

  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'exhibitor', assigned_movie_id: '', exhibitor_id: '' });

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (filterRole) params.role = filterRole;
      if (filterStatus) params.status = filterStatus;
      const data = await getUsers(params);
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filterRole, filterStatus]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  useEffect(() => {
    Promise.allSettled([getMovies(), getExhibitors()]).then(([mRes, eRes]) => {
      if (mRes.status === 'fulfilled') setMovies(mRes.value || []);
      if (eRes.status === 'fulfilled') setExhibitors(eRes.value || []);
    });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setActionLoading('form');
    setError('');
    try {
      if (editUser) {
        await updateUser(editUser._id, form);
        setSuccess('User updated successfully');
      } else {
        await createUser(form);
        setSuccess('User created successfully');
      }
      setShowForm(false);
      setEditUser(null);
      setForm({ name: '', email: '', password: '', role: 'exhibitor', assigned_movie_id: '', exhibitor_id: '' });
      await fetchUsers();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggle = async (userId) => {
    setActionLoading(userId);
    try {
      await toggleUserStatus(userId);
      await fetchUsers();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleResetPassword = async (userId) => {
    if (!confirm('Reset this user\'s password? A temporary password will be generated.')) return;
    setActionLoading(userId + '_reset');
    try {
      const res = await resetUserPassword(userId);
      setNewPassword({ userId, password: res.tempPassword });
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const openEdit = (user) => {
    setEditUser(user);
    setForm({
      name: user.name,
      email: user.email,
      password: '',
      role: user.role,
      assigned_movie_id: user.assigned_movie_id || '',
      exhibitor_id: user.exhibitor_id || '',
    });
    setShowForm(true);
  };

  return (
    <div className="min-h-screen bg-[#F6F2EA]">
      <RoleBasedNavigation userRole="admin" />

      <div className="main-content">
        <div className="content-container">
          <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <button onClick={() => navigate('/admin-dashboard')} className="mb-3 flex items-center gap-1.5 text-xs font-medium text-[#8A7F6F] hover:text-[#111111]">
                <Icon name="ArrowLeft" size={14} />
                Back to dashboard
              </button>
              <p className="app-label">Access</p>
              <h1 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[#111111]">Users</h1>
              <p className="mt-2 text-sm text-[#7D7263]">Create and manage admin, manager, producer and exhibitor accounts.</p>
            </div>
            <button
              onClick={() => { setEditUser(null); setForm({ name: '', email: '', password: '', role: 'exhibitor', assigned_movie_id: '', exhibitor_id: '' }); setShowForm(true); }}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#111111] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#2A2621]"
            >
              <Icon name="UserPlus" size={16} />
              Add user
            </button>
          </div>

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl border border-[#FFC4B8] bg-[#FFF1EE] p-3">
              <Icon name="AlertCircle" size={16} className="text-[#F0382B]" />
              <p className="text-sm text-[#A3231B]">{error}</p>
              <button onClick={() => setError('')} className="ml-auto"><Icon name="X" size={14} className="text-[#A3231B]" /></button>
            </div>
          )}

          {success && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl border border-[#C9EBD9] bg-[#E6F7EE] p-3">
              <Icon name="CheckCircle2" size={16} className="text-[#1E9E63]" />
              <p className="text-sm text-[#157A4B]">{success}</p>
              <button onClick={() => setSuccess('')} className="ml-auto"><Icon name="X" size={14} className="text-[#157A4B]" /></button>
            </div>
          )}

          {newPassword && (
            <div className="mb-4 rounded-[24px] border border-[#F2C97F] bg-[#FDF0DC] p-4">
              <p className="text-sm font-semibold text-[#855316]">Password reset successfully</p>
              <p className="mt-1 text-xs text-[#A96A18]">
                Temporary password: <code className="rounded bg-white/70 px-2 py-0.5 font-mono">{newPassword.password}</code>
              </p>
              <p className="mt-1 text-xs text-[#A96A18]">Share this with the user immediately. It cannot be shown again.</p>
              <button onClick={() => setNewPassword(null)} className="mt-2 text-xs font-medium text-[#A96A18] underline">Dismiss</button>
            </div>
          )}

          <div className="mb-4 flex flex-wrap items-center gap-3">
            <select value={filterRole} onChange={(e) => setFilterRole(e.target.value)} className="h-10 rounded-full border border-[#E2D9CB] bg-white px-4 text-sm text-[#111111]">
              <option value="">All roles</option>
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="h-10 rounded-full border border-[#E2D9CB] bg-white px-4 text-sm text-[#111111]">
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <span className="app-pill h-10 text-xs">{users.length} users</span>
          </div>

          <div className="app-card overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Icon name="Loader2" size={24} className="animate-spin text-[#8A7F6F]" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="app-thead">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold">Name</th>
                      <th className="px-4 py-3 text-left font-semibold">Email</th>
                      <th className="px-4 py-3 text-left font-semibold">Role</th>
                      <th className="px-4 py-3 text-left font-semibold">Assignment</th>
                      <th className="px-4 py-3 text-center font-semibold">Status</th>
                      <th className="px-4 py-3 text-center font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EAE0]">
                    {users.length === 0 ? (
                      <tr><td colSpan={6} className="py-10 text-center text-[#8A7F6F]">No users found</td></tr>
                    ) : users.map((u) => (
                      <tr key={u._id} className="transition-colors hover:bg-[#FBF8F2]">
                        <td className="px-4 py-3 font-semibold text-[#111111]">{u.name}</td>
                        <td className="px-4 py-3 text-[#6B6257]">{u.email}</td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${ROLE_COLORS[u.role] || 'bg-[#F5F0E7] text-[#5D5448]'}`}>
                            {u.role}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#8A7F6F]">
                          {u.assigned_movie_id || u.exhibitor_id || '—'}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${u.status === 'active' ? 'bg-[#E6F7EE] text-[#157A4B]' : 'bg-[#F5F0E7] text-[#6B6257]'}`}>
                            {u.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <button onClick={() => openEdit(u)} title="Edit" className="flex h-8 w-8 items-center justify-center rounded-full text-[#8A7F6F] hover:bg-[#F5F0E7] hover:text-[#111111]">
                              <Icon name="Edit" size={14} />
                            </button>
                            <button
                              onClick={() => handleToggle(u._id)}
                              disabled={actionLoading === u._id}
                              title={u.status === 'active' ? 'Deactivate' : 'Activate'}
                              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#F5F0E7] disabled:opacity-50"
                            >
                              {actionLoading === u._id
                                ? <Icon name="Loader2" size={14} className="animate-spin" />
                                : <Icon name={u.status === 'active' ? 'UserX' : 'UserCheck'} size={14} className={u.status === 'active' ? 'text-[#F0382B]' : 'text-[#1E9E63]'} />
                              }
                            </button>
                            <button
                              onClick={() => handleResetPassword(u._id)}
                              disabled={actionLoading === u._id + '_reset'}
                              title="Reset password"
                              className="flex h-8 w-8 items-center justify-center rounded-full text-[#8A7F6F] hover:bg-[#F5F0E7] hover:text-[#111111] disabled:opacity-50"
                            >
                              <Icon name="KeyRound" size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-[#111111]/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[32px] border border-[#E6DFD3] bg-white p-6 shadow-lift">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="app-label">Account</p>
                <h3 className="mt-1.5 text-xl font-bold text-[#111111]">{editUser ? 'Edit user' : 'Create user'}</h3>
              </div>
              <button onClick={() => setShowForm(false)} className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2D9CB] text-[#6B6257] hover:border-[#111111] hover:text-[#111111]">
                <Icon name="X" size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="app-label">Full name *</label>
                <input required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className="app-input mt-1.5" />
              </div>
              <div>
                <label className="app-label">Email *</label>
                <input required type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} className="app-input mt-1.5" />
              </div>
              {!editUser && (
                <div>
                  <label className="app-label">Password *</label>
                  <input required type="password" value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} className="app-input mt-1.5" />
                </div>
              )}
              <div>
                <label className="app-label">Role *</label>
                <select required value={form.role} onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))} className="app-input mt-1.5">
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              {(form.role === 'manager' || form.role === 'producer') && (
                <div>
                  <label className="app-label">Assigned movie</label>
                  <select value={form.assigned_movie_id} onChange={(e) => setForm((p) => ({ ...p, assigned_movie_id: e.target.value }))} className="app-input mt-1.5">
                    <option value="">— Select movie —</option>
                    {movies.map((m) => <option key={m.movie_id} value={m.movie_id}>{m.title} ({m.movie_id})</option>)}
                  </select>
                </div>
              )}
              {form.role === 'exhibitor' && (
                <div>
                  <label className="app-label">Linked exhibitor</label>
                  <select value={form.exhibitor_id} onChange={(e) => setForm((p) => ({ ...p, exhibitor_id: e.target.value }))} className="app-input mt-1.5">
                    <option value="">— Select exhibitor —</option>
                    {exhibitors.map((ex) => <option key={ex._id} value={ex._id}>{ex.name} ({ex.exhibitor_id})</option>)}
                  </select>
                </div>
              )}
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowForm(false)} className="h-11 flex-1 rounded-full border border-[#E2D9CB] bg-white text-sm font-semibold text-[#111111] hover:border-[#111111]">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading === 'form'} className="h-11 flex-1 rounded-full bg-[#111111] text-sm font-semibold text-white hover:bg-[#2A2621] disabled:opacity-50">
                  {actionLoading === 'form' ? 'Saving…' : editUser ? 'Save changes' : 'Create user'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagement;
