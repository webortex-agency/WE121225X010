import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { changePassword } from '../../utils/api';
import { setCredentials } from '../../store/authSlice';
import roleHome from '../../utils/roleHome';
import RoleBasedNavigation from '../../components/ui/RoleBasedNavigation';
import Button from '../../components/ui/Button';
import Icon from '../../components/AppIcon';

const ChangePasswordPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { userInfo } = useSelector((state) => state.auth);
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setError('');
    setMessage('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');

    if (form.new_password.length < 10) {
      setError('New password must be at least 10 characters.');
      return;
    }
    if (form.new_password !== form.confirm_password) {
      setError('New password and confirmation do not match.');
      return;
    }

    setBusy(true);
    try {
      const response = await changePassword({
        current_password: form.current_password,
        new_password: form.new_password,
      });
      dispatch(
        setCredentials({
          token: response.token,
          refresh_token: response.refresh_token,
          user: response.user,
        })
      );
      setMessage('Password updated. Redirecting…');
      setForm({ current_password: '', new_password: '', confirm_password: '' });
      setTimeout(() => navigate(roleHome({ user: response.user })), 800);
    } catch (err) {
      setError(err.message || 'Could not update password');
    } finally {
      setBusy(false);
    }
  };

  const home = roleHome(userInfo);

  return (
    <div className="min-h-screen bg-[#F6F2EA]">
      <RoleBasedNavigation userRole={userInfo?.user?.role || 'admin'} />

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="app-label">Account</p>
            <h1 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[#111111]">Change password</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#7D7263]">
              Choose a strong password you do not use anywhere else.
            </p>
          </div>
          <Button variant="outline" onClick={() => navigate(home)}>
            <Icon name="ArrowLeft" size={16} />
            Back to dashboard
          </Button>
        </header>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="app-card p-5 sm:p-7">
            <div className="flex items-start gap-3 rounded-[22px] border border-[#D8CCFF] bg-[#EEE8FF] px-4 py-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#6454D8]">
                <Icon name={userInfo?.user?.must_change_password ? 'KeyRound' : 'ShieldCheck'} size={17} />
              </span>
              <p className="text-sm leading-relaxed text-[#5D4F9C]">
                {userInfo?.user?.must_change_password
                  ? 'Your account was created with a temporary password. Choose a new password to continue.'
                  : 'Choose a new password. This signs out your other sessions.'}
              </p>
            </div>

            {error && (
              <p className="mt-4 rounded-2xl border border-[#FFC4B8] bg-[#FFF1EE] px-4 py-3 text-sm text-[#A3231B]">{error}</p>
            )}
            {message && (
              <p className="mt-4 rounded-2xl border border-[#C9EBD9] bg-[#E6F7EE] px-4 py-3 text-sm text-[#157A4B]">{message}</p>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <label className="block">
                <span className="app-label">Current password</span>
                <input
                  type="password"
                  name="current_password"
                  value={form.current_password}
                  onChange={handleChange}
                  autoComplete="current-password"
                  className="app-input mt-1.5"
                  placeholder="Leave blank if you have never set a password"
                />
              </label>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block">
                  <span className="app-label">New password</span>
                  <input
                    type="password"
                    name="new_password"
                    value={form.new_password}
                    onChange={handleChange}
                    autoComplete="new-password"
                    required
                    minLength={10}
                    className="app-input mt-1.5"
                    placeholder="At least 10 characters"
                  />
                </label>
                <label className="block">
                  <span className="app-label">Confirm new password</span>
                  <input
                    type="password"
                    name="confirm_password"
                    value={form.confirm_password}
                    onChange={handleChange}
                    autoComplete="new-password"
                    required
                    minLength={10}
                    className="app-input mt-1.5"
                    placeholder="Repeat the new password"
                  />
                </label>
              </div>

              <Button type="submit" size="lg" fullWidth loading={busy}>
                <Icon name="Lock" size={17} />
                {busy ? 'Updating…' : 'Update password'}
              </Button>
            </form>
          </div>

          <aside className="space-y-4">
            <div className="rounded-[28px] border border-[#EBE4D8] bg-[#FBF8F2] p-5">
              <p className="app-label">Password checklist</p>
              <ul className="mt-4 space-y-3 text-sm text-[#5D5448]">
                {[
                  'At least 10 characters',
                  'Upper, lower, number and symbol',
                  'Avoid names or common words',
                  'Keep it unique to MEDMS',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Icon name="Check" size={16} className="mt-0.5 text-[#1E9E63]" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-[28px] border border-[#E6DFD3] bg-white p-5 shadow-card">
              <span className="app-icon-tile bg-[#FFE1DB] text-[#C92A20]">
                <Icon name="LogOut" size={18} />
              </span>
              <p className="mt-4 text-sm font-semibold text-[#111111]">Other sessions</p>
              <p className="mt-1 text-xs leading-relaxed text-[#8A7F6F]">
                Updating your password signs out every other device. You will stay signed in here.
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default ChangePasswordPage;

