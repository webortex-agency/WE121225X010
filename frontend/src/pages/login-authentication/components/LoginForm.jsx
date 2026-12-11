import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { QRCodeSVG } from 'qrcode.react';
import { useLoginMutation } from '../../../store/usersApiSlice';
import { setCredentials } from '../../../store/authSlice';
import {
  requestExhibitorOtp,
  verifyExhibitorOtp,
  startMfaSetup,
  enableMfa,
  verifyMfaChallenge,
} from '../../../utils/api';
import roleHome from '../../../utils/roleHome';
import Input from '../../../components/ui/Input';
import Button from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import Icon from '../../../components/AppIcon';

const nextPath = (response) =>
  response?.user?.must_change_password ? '/account/password' : roleHome(response);

const copyText = async (value) => {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
};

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

  const [flow, setFlow] = useState(null);
  const [setupData, setSetupData] = useState(null);
  const [setupLoading, setSetupLoading] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [copied, setCopied] = useState('');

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

  const finishSession = (response) => {
    dispatch(
      setCredentials({
        token: response.token,
        refresh_token: response.refresh_token,
        user: response.user,
      })
    );
    navigate(nextPath(response));
  };

  const beginSetup = async (setupToken, user) => {
    setFlow({ step: 'setup', token: setupToken, user });
    setSetupLoading(true);
    try {
      const data = await startMfaSetup(setupToken);
      setSetupData(data);
    } catch (err) {
      setFlow(null);
      setLoginError(err.message || 'Could not start authenticator setup.');
    } finally {
      setSetupLoading(false);
    }
  };

  const handleAuthResponse = async (response) => {
    if (response?.mfa_setup_required) {
      await beginSetup(response.setup_token, response.user);
      return;
    }
    if (response?.mfa_required) {
      setFlow({ step: 'challenge', token: response.challenge_token, user: response.user });
      setMfaCode('');
      return;
    }
    if (response?.token) {
      finishSession(response);
      return;
    }
    setLoginError('Sign-in could not be completed. Please try again.');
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
      await handleAuthResponse(res);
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
      await handleAuthResponse(res);
    } catch (err) {
      setLoginError(err.message || 'Invalid or expired code.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleEnableMfa = async (e) => {
    e.preventDefault();
    setLoginError('');
    if (!/^\d{6}$/.test(mfaCode.trim())) {
      setLoginError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setSetupLoading(true);
    try {
      const res = await enableMfa(flow.token, mfaCode.trim());
      setRecoveryCodes(res.recovery_codes || []);
      setFlow({ step: 'recovery', session: res, user: res.user });
    } catch (err) {
      setLoginError(err.message || 'Could not confirm the authenticator code.');
    } finally {
      setSetupLoading(false);
    }
  };

  const handleVerifyChallenge = async (e) => {
    e.preventDefault();
    setLoginError('');
    if (!mfaCode.trim()) {
      setLoginError(useRecoveryCode ? 'Enter a recovery code.' : 'Enter your authenticator code.');
      return;
    }
    setSetupLoading(true);
    try {
      const res = await verifyMfaChallenge({
        challengeToken: flow.token,
        code: useRecoveryCode ? undefined : mfaCode.trim(),
        recoveryCode: useRecoveryCode ? mfaCode.trim() : undefined,
      });
      finishSession(res);
    } catch (err) {
      setLoginError(err.message || 'Invalid authentication code.');
    } finally {
      setSetupLoading(false);
    }
  };

  const handleCopy = async (key, value) => {
    const ok = await copyText(value);
    if (ok) {
      setCopied(key);
      setTimeout(() => setCopied(''), 1800);
    }
  };

  const downloadRecoveryCodes = () => {
    const content = [
      'MEDMS authenticator recovery codes',
      `Account: ${flow?.user?.email || ''}`,
      'Each code can be used once. Store them somewhere safe.',
      '',
      ...recoveryCodes,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'medms-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  const resetFlow = () => {
    setFlow(null);
    setSetupData(null);
    setMfaCode('');
    setUseRecoveryCode(false);
    setRecoveryCodes([]);
    setLoginError('');
  };

  const busy = isLoading || otpLoading || setupLoading;

  if (flow?.step === 'setup') {
    return (
      <div className="w-full space-y-6">
        <div className="flex items-start gap-3 rounded-2xl border border-[#D8CCFF] bg-[#EEE8FF] p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#6454D8]">
            <Icon name="ShieldCheck" size={19} />
          </span>
          <div>
            <p className="text-sm font-semibold text-[#4B3D91]">Secure your account</p>
            <p className="mt-1 text-xs leading-relaxed text-[#5D4F9C]">
              Scan the QR code with Google Authenticator, Microsoft Authenticator, 1Password or any
              TOTP app. A code is required on every future sign-in.
            </p>
          </div>
        </div>

        {loginError && (
          <div className="flex items-start gap-3 rounded-2xl border border-[#FFC4B8] bg-[#FFF1EE] p-4">
            <Icon name="AlertCircle" size={20} className="mt-0.5 flex-shrink-0 text-[#F0382B]" />
            <p className="text-sm text-[#A3231B]">{loginError}</p>
          </div>
        )}

        {setupLoading && !setupData ? (
          <div className="flex items-center justify-center gap-3 rounded-[24px] border border-[#EDE7DC] bg-[#FBF8F2] p-10 text-sm text-[#7D7263]">
            <Icon name="Loader2" size={18} className="animate-spin" />
            Preparing your authenticator…
          </div>
        ) : (
          setupData && (
            <>
              <div className="flex flex-col items-center gap-4 rounded-[26px] border border-[#EDE7DC] bg-[#FBF8F2] p-5">
                <div className="rounded-[20px] bg-white p-4 shadow-card">
                  <QRCodeSVG value={setupData.otpauth_uri} size={184} level="M" includeMargin />
                </div>
                <div className="text-center">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8A7F6F]">
                    Can&apos;t scan?
                  </p>
                  <p className="mt-2 text-sm text-[#5D5448]">Enter this setup key manually:</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('secret', setupData.secret)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#E2D9CB] bg-white px-4 py-3 text-left transition-colors hover:border-[#111111]"
                >
                  <code className="break-all font-mono text-xs tracking-[0.06em] text-[#111111]">
                    {setupData.secret}
                  </code>
                  <span className="shrink-0 text-[11px] font-semibold text-[#6454D8]">
                    {copied === 'secret' ? 'Copied' : 'Copy'}
                  </span>
                </button>
              </div>

              <form onSubmit={handleEnableMfa} className="space-y-4">
                <Input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  label="6-digit authenticator code"
                  placeholder="123456"
                  value={mfaCode}
                  onChange={(e) => {
                    setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setLoginError('');
                  }}
                  disabled={busy}
                  required
                />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button type="button" variant="outline" size="lg" onClick={resetFlow} disabled={busy}>
                    Back
                  </Button>
                  <Button type="submit" size="lg" fullWidth loading={setupLoading} iconName="ShieldCheck">
                    Turn on authenticator
                  </Button>
                </div>
              </form>
            </>
          )
        )}
      </div>
    );
  }

  if (flow?.step === 'recovery') {
    return (
      <div className="w-full space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-[#C9EBD9] bg-[#E6F7EE] p-4">
          <Icon name="BadgeCheck" size={22} className="mt-0.5 shrink-0 text-[#157A4B]" />
          <div>
            <p className="text-sm font-semibold text-[#0F5E3A]">Authenticator is on</p>
            <p className="mt-1 text-xs leading-relaxed text-[#157A4B]">
              Save these one-time recovery codes. Each works once if you lose your phone.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-[24px] border border-[#EDE7DC] bg-[#FBF8F2] p-4">
          {recoveryCodes.map((code) => (
            <code key={code} className="rounded-xl bg-white px-3 py-2 text-center font-mono text-xs text-[#111111]">
              {code}
            </code>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" variant="outline" onClick={() => handleCopy('recovery', recoveryCodes.join('\n'))}>
            <Icon name={copied === 'recovery' ? 'Check' : 'Copy'} size={16} />
            {copied === 'recovery' ? 'Copied' : 'Copy codes'}
          </Button>
          <Button type="button" variant="outline" onClick={downloadRecoveryCodes}>
            <Icon name="Download" size={16} />
            Download
          </Button>
        </div>

        <Button
          type="button"
          size="lg"
          fullWidth
          onClick={() => finishSession(flow.session)}
          iconName="ArrowRight"
          iconPosition="right"
        >
          I have saved these codes
        </Button>
      </div>
    );
  }

  if (flow?.step === 'challenge') {
    return (
      <form onSubmit={handleVerifyChallenge} className="w-full space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-[#D8CCFF] bg-[#EEE8FF] p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#6454D8]">
            <Icon name="KeyRound" size={19} />
          </span>
          <div>
            <p className="text-sm font-semibold text-[#4B3D91]">Verify it&apos;s you</p>
            <p className="mt-1 text-xs leading-relaxed text-[#5D4F9C]">
              {useRecoveryCode
                ? 'Enter one of the recovery codes you saved when you set up your authenticator.'
                : `Enter the 6-digit code from your authenticator app for ${flow.user?.email || 'your account'}.`}
            </p>
          </div>
        </div>

        {loginError && (
          <div className="flex items-start gap-3 rounded-2xl border border-[#FFC4B8] bg-[#FFF1EE] p-4">
            <Icon name="AlertCircle" size={20} className="mt-0.5 flex-shrink-0 text-[#F0382B]" />
            <p className="text-sm text-[#A3231B]">{loginError}</p>
          </div>
        )}

        <Input
          type="text"
          inputMode={useRecoveryCode ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          label={useRecoveryCode ? 'Recovery code' : 'Authenticator code'}
          placeholder={useRecoveryCode ? 'XXXXX-XXXXX' : '123456'}
          value={mfaCode}
          onChange={(e) => {
            setMfaCode(useRecoveryCode ? e.target.value.toUpperCase() : e.target.value.replace(/\D/g, '').slice(0, 6));
            setLoginError('');
          }}
          disabled={busy}
          required
        />

        <button
          type="button"
          onClick={() => {
            setUseRecoveryCode((value) => !value);
            setMfaCode('');
            setLoginError('');
          }}
          className="text-xs font-semibold text-[#6454D8] underline underline-offset-4"
        >
          {useRecoveryCode ? 'Use authenticator code instead' : 'Use a recovery code instead'}
        </button>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" variant="outline" size="lg" onClick={resetFlow} disabled={busy}>
            Back
          </Button>
          <Button type="submit" size="lg" fullWidth loading={setupLoading} iconName="ShieldCheck" iconPosition="right">
            Verify and sign in
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={useOtp ? handleVerifyOtp : handleSubmit} className="w-full space-y-6">
      {loginError && (
        <div className="flex items-start gap-3 rounded-2xl border border-[#FFC4B8] bg-[#FFF1EE] p-4">
          <Icon name="AlertCircle" size={20} className="mt-0.5 flex-shrink-0 text-[#F0382B]" />
          <p className="text-sm text-[#A3231B]">{loginError}</p>
        </div>
      )}

      {role === 'exhibitor' && (
        <div className="flex items-center justify-between gap-3 rounded-[20px] border border-[#EDE7DC] bg-[#FBF8F2] px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-[#111111]">Use a one-time code</p>
            <p className="mt-0.5 text-xs text-[#8A7F6F]">Sign in with your phone or email, no password.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setUseOtp((v) => !v);
              setLoginError('');
              setOtpMessage('');
            }}
            className="shrink-0 rounded-full border border-[#E2D9CB] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#111111]"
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
              {otpMessage && (
                <p className="rounded-2xl border border-[#C9EBD9] bg-[#E6F7EE] px-4 py-3 text-sm text-[#157A4B]">
                  {otpMessage}
                </p>
              )}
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
              description="Required to access your assigned movie dashboard"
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

      <div className="flex flex-col gap-2 pt-1 sm:flex-row">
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
          {useOtp ? (otpSent ? 'Verify code' : 'Enter code') : isLoading ? 'Signing in...' : 'Sign in'}
        </Button>
      </div>
    </form>
  );
};

export default LoginForm;
