import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { useLoginMutation } from '../../../store/usersApiSlice';
import { setCredentials } from '../../../store/authSlice';
import { requestExhibitorOtp, verifyExhibitorOtp } from '../../../utils/api';
import roleHome from '../../../utils/roleHome';
import Input from '../../../components/ui/Input';
import Button from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import Icon from '../../../components/AppIcon';

const nextPath = (response) =>
  response?.user?.must_change_password ? '/account/password' : roleHome(response);

const LoginForm = ({ role, onBack }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [login, { isLoading }] = useLoginMutation();

  const [formData, setFormData] = useState({
    email: '',
    password: '',
    movie_id: '',
    rememberMe: false,
  });
  const [errors, setErrors] = useState({});
  const [loginError, setLoginError] = useState('');

  const [useOtp, setUseOtp] = useState(false);
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpMessage, setOtpMessage] = useState('');

  const validateForm = () => {
    if (useOtp) return true;
    const newErrors = {};

    if (!formData.email.trim()) {
      newErrors.email = 'Email address is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }

    if (role === 'manager' || role === 'producer') {
      if (!formData.movie_id.trim()) {
        newErrors.movie_id = 'Movie ID is required for your role';
      } else if (!/^MOV-\d{4}-\d{3}$/.test(formData.movie_id)) {
        newErrors.movie_id = 'Invalid format. Use MOV-YYYY-XXX';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    if (loginError) setLoginError('');
  };

  const handleCheckboxChange = (e) => {
    setFormData((prev) => ({ ...prev, rememberMe: e.target.checked }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');
    if (useOtp) return;
    if (!validateForm()) return;

    try {
      const payload = { ...formData };
      if (role !== 'manager' && role !== 'producer') delete payload.movie_id;
      const res = await login(payload).unwrap();
      dispatch(setCredentials({ ...res }));
      navigate(nextPath(res));
    } catch (err) {
      setLoginError(err.data?.message || err.data?.error || 'An unexpected error occurred.');
    }
  };

  const handleSendOtp = async () => {
    setLoginError('');
    setOtpMessage('');
    if (!otpIdentifier.trim()) {
      setLoginError('Enter your phone number or email.');
      return;
    }
    setOtpLoading(true);
    try {
      const res = await requestExhibitorOtp(otpIdentifier.trim());
      setOtpSent(true);
      setOtpMessage(res.dev_code ? `Demo code: ${res.dev_code}` : res.message);
    } catch (err) {
      setLoginError(err.message || 'Could not send code.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setLoginError('');
    if (!otpCode.trim()) {
      setLoginError('Enter the code you received.');
      return;
    }
    setOtpLoading(true);
    try {
      const res = await verifyExhibitorOtp(otpIdentifier.trim(), otpCode.trim());
      dispatch(setCredentials({ ...res }));
      navigate(nextPath(res));
    } catch (err) {
      setLoginError(err.message || 'Invalid or expired code.');
    } finally {
      setOtpLoading(false);
    }
  };

  const busy = isLoading || otpLoading;

  return (
    <form onSubmit={useOtp ? handleVerifyOtp : handleSubmit} className="w-full space-y-6">
      {loginError && (
        <div className="bg-error/10 border border-error/20 rounded-md p-4 flex items-start gap-3">
          <Icon name="AlertCircle" size={20} className="text-error flex-shrink-0 mt-0.5" />
          <p className="text-sm text-error">{loginError}</p>
        </div>
      )}

      {role === 'exhibitor' && (
        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3">
          <div>
            <p className="text-sm font-medium text-slate-900">Use a one-time code</p>
            <p className="text-xs text-slate-500">Sign in with your phone or email, no password.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setUseOtp((v) => !v);
              setLoginError('');
              setOtpMessage('');
            }}
            className="rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700"
          >
            {useOtp ? 'Use password' : 'Send code'}
          </button>
        </div>
      )}

      {useOtp ? (
        <>
          <Input
            type="text"
            name="otpIdentifier"
            label="Phone number or email"
            placeholder="9000000001"
            value={otpIdentifier}
            onChange={(e) => setOtpIdentifier(e.target.value)}
            disabled={busy}
            required
          />
          <Button
            type="button"
            variant="outline"
            size="lg"
            fullWidth
            onClick={handleSendOtp}
            loading={otpLoading && !otpSent}
            disabled={busy && otpSent}
          >
            {otpSent ? 'Resend code' : 'Send code'}
          </Button>
          {otpSent && (
            <>
              <Input
                type="text"
                name="otpCode"
                label="6-digit code"
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                disabled={busy}
                required
              />
              {otpMessage && <p className="text-sm text-emerald-700">{otpMessage}</p>}
            </>
          )}
        </>
      ) : (
        <>
          <Input
            type="email"
            name="email"
            label="Email Address"
            placeholder="Enter your email address"
            value={formData.email}
            onChange={handleInputChange}
            error={errors.email}
            required
            disabled={busy}
          />
          <Input
            type="password"
            name="password"
            label="Password"
            placeholder="Enter your password"
            value={formData.password}
            onChange={handleInputChange}
            error={errors.password}
            required
            disabled={busy}
          />

          {(role === 'manager' || role === 'producer') && (
            <Input
              type="text"
              name="movie_id"
              label="Movie ID"
              placeholder="MOV-YYYY-XXX"
              value={formData.movie_id}
              onChange={handleInputChange}
              error={errors.movie_id}
              required
              disabled={busy}
              helpText="Required to access your assigned movie dashboard"
            />
          )}

          <div className="flex items-center">
            <Checkbox
              label="Remember me"
              checked={formData.rememberMe}
              onChange={handleCheckboxChange}
              disabled={busy}
            />
          </div>
        </>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <Button type="button" variant="outline" size="lg" onClick={onBack} disabled={busy}>
          Back
        </Button>
        <Button
          type="submit"
          variant="default"
          size="lg"
          fullWidth
          loading={useOtp ? otpLoading : isLoading}
          iconName={useOtp ? 'KeyRound' : 'LogIn'}
          iconPosition="right"
        >
          {useOtp ? (otpSent ? 'Verify code' : 'Enter code') : isLoading ? 'Signing in...' : 'Sign In'}
        </Button>
      </div>
    </form>
  );
};

export default LoginForm;
