import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { logout } from '../../store/authSlice';
import { logoutSession } from '../../utils/api';
import Icon from '../AppIcon';

const NAV = {
  admin: [
    { label: 'Overview', items: [{ path: '/admin-dashboard', label: 'Dashboard', icon: 'LayoutDashboard' }] },
    {
      label: 'Operations',
      items: [
        { path: '/admin/entries', label: 'Entry review', icon: 'CheckSquare' },
        { path: '/admin/movies', label: 'Movies', icon: 'Film' },
        { path: '/admin/exhibitors', label: 'Exhibitors', icon: 'Building2' },
        { path: '/statements', label: 'Statements', icon: 'FileText' },
        { path: '/closing-statement-generation', label: 'Closing statements', icon: 'FileSignature' },
        { path: '/admin/users', label: 'Users', icon: 'Users' },
      ],
    },
    {
      label: 'Insights',
      items: [
        { path: '/admin/analytics', label: 'Analytics', icon: 'BarChart3' },
        { path: '/account/password', label: 'Password', icon: 'KeyRound' },
      ],
    },
  ],
  manager: [
    { label: 'Overview', items: [{ path: '/movie-manager-dashboard', label: 'Movie desk', icon: 'Film' }] },
    { label: 'Account', items: [{ path: '/account/password', label: 'Password', icon: 'KeyRound' }] },
  ],
  producer: [
    { label: 'Overview', items: [{ path: '/movie-manager-dashboard', label: 'Movie desk', icon: 'Film' }] },
    { label: 'Account', items: [{ path: '/account/password', label: 'Password', icon: 'KeyRound' }] },
  ],
  exhibitor: [
    {
      label: 'Overview',
      items: [
        { path: '/entry', label: 'Submit entry', icon: 'ClipboardList' },
        { path: '/exhibitor/dashboard', label: 'Scheduling', icon: 'CalendarDays' },
      ],
    },
    {
      label: 'Records',
      items: [
        { path: '/exhibitor/collections', label: 'Collections', icon: 'FileText' },
        { path: '/exhibitor/ledger', label: 'Ledger', icon: 'BookOpen' },
      ],
    },
    {
      label: 'Account',
      items: [
        { path: '/exhibitor/profile', label: 'Profile', icon: 'Settings' },
        { path: '/account/password', label: 'Password', icon: 'KeyRound' },
      ],
    },
  ],
  founder: [
    { label: 'Overview', items: [{ path: '/founder-dashboard', label: 'Founder desk', icon: 'LayoutDashboard' }] },
    { label: 'Account', items: [{ path: '/account/password', label: 'Password', icon: 'KeyRound' }] },
  ],
};

const ROLE_LABEL = {
  admin: 'Administrator',
  manager: 'Movie manager',
  producer: 'Producer',
  exhibitor: 'Exhibitor',
  founder: 'Founder',
};

const PAGE_TITLES = [
  ['/founder-dashboard', 'Founder desk'],
  ['/admin-dashboard', 'Dashboard'],
  ['/admin/entries', 'Entry review'],
  ['/admin/movies', 'Movies'],
  ['/admin/exhibitors', 'Exhibitors'],
  ['/admin/analytics', 'Analytics'],
  ['/admin/users', 'Users'],
  ['/statements', 'Statements'],
  ['/closing-statement-generation', 'Closing statements'],
  ['/account/password', 'Password'],
  ['/entry', 'Daily entry'],
  ['/exhibitor/dashboard', 'Scheduling'],
  ['/exhibitor/collections', 'Collections'],
  ['/exhibitor/ledger', 'Ledger'],
  ['/exhibitor/profile', 'Profile'],
  ['/movie-manager-dashboard', 'Movie desk'],
];

const titleForPath = (pathname) =>
  PAGE_TITLES.find(([path]) => pathname === path || pathname.startsWith(`${path}/`))?.[1] || 'Dashboard';

const RoleBasedNavigation = ({ userRole = 'admin' }) => {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { userInfo } = useSelector((state) => state.auth);

  const role = userInfo?.user?.role || userRole;
  const name = userInfo?.user?.name || 'MEDMS User';
  const sections = NAV[role] || NAV.admin;
  const roleLabel = ROLE_LABEL[role] || 'Member';
  const homePath =
    role === 'founder'
      ? '/founder-dashboard'
      : role === 'exhibitor'
        ? '/entry'
        : role === 'manager' || role === 'producer'
          ? '/movie-manager-dashboard'
          : '/admin-dashboard';
  const initials = useMemo(
    () =>
      name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase() || 'MU',
    [name]
  );

  useEffect(() => {
    document.body.classList.add('app-shell-active');
    return () => document.body.classList.remove('app-shell-active');
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const handleLogout = async () => {
    await logoutSession();
    dispatch(logout());
    navigate('/');
  };

  const isActive = (path) =>
    location.pathname === path || (path !== '/' && location.pathname.startsWith(`${path}/`));

  const tip =
    role === 'exhibitor'
      ? {
          box: 'bg-[#E6F7EE] border-[#C9EBD9]',
          icon: 'ClipboardCheck',
          title: 'Entry tip',
          text: 'Submit before midnight. Approved tickets are the only ones you are billed for.',
        }
      : role === 'founder'
        ? {
            box: 'bg-[#EEE8FF] border-[#DCD2FF]',
            icon: 'Sparkles',
            title: 'Founder tip',
            text: 'Onboard a distributor, then regenerate their temporary password any time from the desk.',
          }
        : {
            box: 'bg-[#EEE8FF] border-[#DCD2FF]',
            icon: 'Sparkles',
            title: 'Workspace tip',
            text: 'Verify pending entries before month-end. Only approved tickets reach the billing meter.',
          };

  return (
    <>
      <header className="sticky top-0 z-[1000] flex h-16 items-center justify-between border-b border-[#E6DFD3] bg-[#F6F2EA]/95 px-4 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2D9CB] bg-white text-[#111111]"
          aria-label="Open navigation"
        >
          <Icon name="Menu" size={20} />
        </button>
        <div className="text-center">
          <p className="app-label text-[10px]">{roleLabel} workspace</p>
          <p className="text-sm font-semibold text-[#111111]">{titleForPath(location.pathname)}</p>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#111111] text-xs font-semibold text-white">
          {initials}
        </div>
      </header>

      <aside
        className={`app-sidebar fixed inset-y-0 left-0 z-[1100] flex w-[288px] flex-col border-r border-[#E6DFD3] bg-[#F6F2EA] px-5 py-6 transition-transform duration-300 lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => navigate(homePath)} className="flex items-center gap-3 text-left">
            <span className="relative flex h-11 w-11 items-center justify-center rounded-[15px] bg-[#111111] text-white shadow-lift">
              <Icon name="Activity" size={22} />
              <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-[#F6F2EA] bg-[#FF4B3E]" />
            </span>
            <span>
              <span className="block text-lg font-bold leading-5 tracking-tight text-[#111111]">MEDMS</span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8A7F6F]">
                Distribution OS
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2D9CB] bg-white text-[#111111] lg:hidden"
            aria-label="Close navigation"
          >
            <Icon name="X" size={18} />
          </button>
        </div>

        <div className="mt-7 flex-1 overflow-y-auto pr-1 scrollbar-thin">
          <p className="app-label">{roleLabel} workspace</p>
          <nav className="mt-4 space-y-6">
            {sections.map((section) => (
              <div key={section.label}>
                <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#A79B88]">
                  {section.label}
                </p>
                <div className="mt-2 space-y-1">
                  {section.items.map((item) => {
                    const active = isActive(item.path);
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => navigate(item.path)}
                        className={`flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-left text-sm transition-colors ${
                          active
                            ? 'bg-[#111111] font-semibold text-white shadow-lift'
                            : 'font-medium text-[#6B6257] hover:bg-white/70 hover:text-[#111111]'
                        }`}
                      >
                        <Icon name={item.icon} size={17} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className={`mt-5 rounded-[22px] border p-4 ${tip.box}`}>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-[#111111]">
              <Icon name={tip.icon} size={15} />
            </span>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#3F3A32]">{tip.title}</p>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[#4F473D]">{tip.text}</p>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-[22px] border border-[#E6DFD3] bg-white p-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#111111] text-xs font-semibold text-white">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#111111]">{name}</p>
            <p className="truncate text-[11px] text-[#8A7F6F]">{roleLabel}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#8A7F6F] transition-colors hover:bg-[#F5F0E7] hover:text-[#111111]"
            aria-label="Sign out"
          >
            <Icon name="LogOut" size={18} />
          </button>
        </div>
      </aside>

      {open && (
        <button
          type="button"
          aria-label="Close navigation overlay"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[1050] bg-[#111111]/35 backdrop-blur-sm lg:hidden"
        />
      )}
    </>
  );
};

export default RoleBasedNavigation;

