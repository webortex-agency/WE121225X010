import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Icon from '../../components/AppIcon';
import roleHome from '../../utils/roleHome';
import RoleSelection from '../login-authentication/components/RoleSelection';
import LoginForm from '../login-authentication/components/LoginForm';

const signals = [
  { label: 'Per verified ticket', value: '₹0.49', tone: 'bg-[#FFE1DB] text-[#C92A20]', icon: 'Ticket' },
  { label: 'Enterprise cap', value: '₹1,99,999', tone: 'bg-[#EAE4FF] text-[#6454D8]', icon: 'ShieldCheck' },
  { label: 'Rejected entries', value: 'Never billed', tone: 'bg-[#DDF5E6] text-[#157A4B]', icon: 'BadgeCheck' },
];

const LoginPage = () => {
  const [selectedRole, setSelectedRole] = useState(null);
  const navigate = useNavigate();
  const { userInfo } = useSelector((state) => state.auth);

  useEffect(() => {
    if (userInfo?.token && userInfo?.user) {
      navigate(roleHome(userInfo), { replace: true });
    }
  }, [navigate, userInfo]);

  return (
    <div className="min-h-screen bg-[#F6F2EA]">
      <Helmet>
        <title>Sign in — MEDMS</title>
      </Helmet>

      <div className="mx-auto grid min-h-screen max-w-[1440px] gap-10 px-5 py-6 lg:grid-cols-[1.05fr_0.95fr] lg:px-10 lg:py-8">
        <section className="relative hidden flex-col justify-between overflow-hidden rounded-[36px] border border-[#E6DFD3] bg-[#FBF8F2] p-10 lg:flex">
          <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[#FF4B3E]/10 blur-3xl" />
          <div className="absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-[#A78BFA]/15 blur-3xl" />

          <div className="relative">
            <div className="flex items-center gap-3">
              <span className="relative flex h-12 w-12 items-center justify-center rounded-[16px] bg-[#111111] text-white shadow-lift">
                <Icon name="Activity" size={24} />
                <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-[#FBF8F2] bg-[#FF4B3E]" />
              </span>
              <div>
                <p className="text-xl font-bold tracking-tight text-[#111111]">MEDMS</p>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#8A7F6F]">
                  Distribution OS
                </p>
              </div>
            </div>

            <p className="app-label mt-16">Verified distribution</p>
            <h1 className="mt-4 max-w-[560px] text-5xl font-bold leading-[1.06] tracking-[-0.04em] text-[#111111]">
              Every ticket verified. Every rupee accounted for.
            </h1>
            <p className="mt-5 max-w-[500px] text-base leading-relaxed text-[#6B6257]">
              A calm workspace for exhibitors, distributors and the platform owner. Submit entries in
              seconds, review with confidence and bill only what is approved.
            </p>
          </div>

          <div className="relative mt-10 grid gap-3 sm:grid-cols-3">
            {signals.map((signal) => (
              <div key={signal.label} className="rounded-[24px] border border-[#E6DFD3] bg-white/80 p-4">
                <span className={`flex h-9 w-9 items-center justify-center rounded-full ${signal.tone}`}>
                  <Icon name={signal.icon} size={17} />
                </span>
                <p className="mt-5 text-xl font-bold tracking-tight text-[#111111]">{signal.value}</p>
                <p className="mt-1 text-[11px] font-medium text-[#8A7F6F]">{signal.label}</p>
              </div>
            ))}
          </div>

          <div className="relative mt-8 flex items-center justify-between text-xs text-[#8A7F6F]">
            <span>Purpose-built for cinema distribution</span>
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#1E9E63]" />
              Secure workspace
            </span>
          </div>
        </section>

        <section className="flex items-center justify-center">
          <div className="w-full max-w-[520px]">
            <div className="mb-5 flex items-center justify-between lg:hidden">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-[#111111] text-white">
                  <Icon name="Activity" size={22} />
                </span>
                <div>
                  <p className="text-lg font-bold tracking-tight text-[#111111]">MEDMS</p>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8A7F6F]">
                    Distribution OS
                  </p>
                </div>
              </div>
              <Link to="/pricing" className="app-pill text-xs">
                Pricing
              </Link>
            </div>

            <div className="rounded-[32px] border border-[#E6DFD3] bg-white p-6 shadow-lift sm:p-8">
              <div className="mb-7 flex items-start justify-between gap-4">
                <div>
                  <p className="app-label">Welcome back</p>
                  <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#111111]">
                    {selectedRole ? 'Sign in to your workspace' : 'Choose your workspace'}
                  </h2>
                  <p className="mt-2 text-sm text-[#7D7263]">
                    {selectedRole
                      ? 'Use your email and password, or sign in with a one-time code.'
                      : 'Select the role that matches your account.'}
                  </p>
                </div>
                <Link to="/pricing" className="app-pill hidden shrink-0 text-xs lg:inline-flex">
                  <Icon name="Receipt" size={14} />
                  Pricing
                </Link>
              </div>

              {!selectedRole ? (
                <RoleSelection onSelectRole={setSelectedRole} />
              ) : (
                <LoginForm role={selectedRole} onBack={() => setSelectedRole(null)} />
              )}
            </div>

            <div className="mt-5 flex items-center justify-between px-2 text-xs text-[#8A7F6F]">
              <span>Need help? Contact your administrator.</span>
              <Link to="/pricing" className="font-semibold text-[#111111] underline underline-offset-4">
                View pricing
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default LoginPage;
