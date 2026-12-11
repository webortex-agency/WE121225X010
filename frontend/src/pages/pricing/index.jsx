import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/AppIcon';
import { getMeta, API_BASE } from '../../utils/api';

const formatINR = (value) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);

const PricingPage = () => {
  const [fee, setFee] = useState(0.49);
  const [cap, setCap] = useState(199999);

  useEffect(() => {
    getMeta()
      .then((meta) => {
        if (meta?.platform_fee_per_ticket != null) setFee(meta.platform_fee_per_ticket);
        if (meta?.enterprise_cap != null) setCap(meta.enterprise_cap);
      })
      .catch(() => {});
  }, []);

  const exampleTickets = 10000;
  const exampleFee = exampleTickets * fee;

  return (
    <div className="min-h-screen bg-[#F6F2EA]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6 sm:px-6">
        <Link to="/" className="flex items-center gap-3">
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
        </Link>
        <div className="flex items-center gap-2">
          <a href={`${API_BASE}/health`} className="app-pill hidden text-xs sm:inline-flex">
            <span className="h-2 w-2 rounded-full bg-[#1E9E63]" />
            System status
          </a>
          <Link to="/" className="app-pill-dark">
            <Icon name="LogIn" size={15} />
            Sign in
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-16 sm:px-6">
        <section className="relative overflow-hidden rounded-[36px] border border-[#E6DFD3] bg-[#FBF8F2] px-6 py-12 text-center sm:px-12 sm:py-16">
          <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#FF4B3E]/10 blur-3xl" />
          <div className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-[#A78BFA]/15 blur-3xl" />
          <div className="relative">
            <span className="app-pill mx-auto">
              <Icon name="Receipt" size={14} className="text-[#F0382B]" />
              Simple, usage-based pricing
            </span>
            <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-bold leading-[1.05] tracking-[-0.04em] text-[#111111] sm:text-6xl">
              Pay only for verified tickets.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#6B6257]">
              No seat licences. No setup fee. Your platform fee is calculated from Approved show entries,
              and rejected entries are never billed.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link to="/" className="app-pill-dark px-5 py-3">
                <Icon name="ArrowUpRight" size={16} />
                Open workspace
              </Link>
              <a href="#how-it-works" className="app-pill px-5 py-3">
                <Icon name="ListChecks" size={16} />
                How it works
              </a>
            </div>
          </div>
        </section>

        <div className="mt-6 grid gap-5 md:grid-cols-3">
          <div className="app-card p-6">
            <span className="app-icon-tile bg-[#FFE1DB] text-[#C92A20]">
              <Icon name="Ticket" size={20} />
            </span>
            <p className="app-label mt-5">Platform fee</p>
            <p className="mt-2 text-4xl font-bold tracking-tight text-[#111111]">₹{fee}</p>
            <p className="mt-1 text-sm text-[#8A7F6F]">per verified ticket</p>
            <ul className="mt-6 space-y-2.5 text-sm text-[#5D5448]">
              {['Rejected entries never billed', 'Corrections billed once, as a delta', 'No minimum by default'].map(
                (item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Icon name="Check" size={16} className="mt-0.5 text-[#1E9E63]" />
                    {item}
                  </li>
                )
              )}
            </ul>
          </div>

          <div className="app-card p-6">
            <span className="app-icon-tile bg-[#EAE4FF] text-[#6454D8]">
              <Icon name="ShieldCheck" size={20} />
            </span>
            <p className="app-label mt-5">Enterprise cap</p>
            <p className="mt-2 text-4xl font-bold tracking-tight text-[#111111]">{formatINR(cap)}</p>
            <p className="mt-1 text-sm text-[#8A7F6F]">per movie, only if you opt in</p>
            <ul className="mt-6 space-y-2.5 text-sm text-[#5D5448]">
              {['Off by default', 'Protects large releases', 'Configured per distributor'].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Icon name="Check" size={16} className="mt-0.5 text-[#1E9E63]" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[28px] border border-[#D8CCFF] bg-[#EEE8FF] p-6 shadow-card">
            <span className="app-icon-tile bg-white/80 text-[#6454D8]">
              <Icon name="Calculator" size={20} />
            </span>
            <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6454D8]">Example</p>
            <p className="mt-2 text-4xl font-bold tracking-tight text-[#111111]">{formatINR(exampleFee)}</p>
            <p className="mt-1 text-sm text-[#5D4F9C]">
              {exampleTickets.toLocaleString('en-IN')} verified tickets × ₹{fee}
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-[#5D4F9C]">
              {['Fee is on platform usage', 'Tax treatment configurable', 'Exportable CSV + invoices'].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Icon name="Check" size={16} className="mt-0.5 text-[#6454D8]" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <section id="how-it-works" className="app-card mt-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="app-label">Billing meter</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#111111]">How the fee is counted</h2>
            </div>
            <span className="app-pill text-xs">
              <Icon name="FileCheck2" size={14} />
              Auditable by design
            </span>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Exhibitor submits',
                text: 'Movie, ticket price and tickets sold — a three-input form, available in English, Telugu and Tamil.',
                tone: 'bg-[#FFE1DB] text-[#C92A20]',
                icon: 'ClipboardList',
              },
              {
                step: '02',
                title: 'Admin verifies',
                text: 'Each entry is Approved or Rejected. Approved entries lock and form the Verified Books.',
                tone: 'bg-[#EAE4FF] text-[#6454D8]',
                icon: 'BadgeCheck',
              },
              {
                step: '03',
                title: 'Platform bills',
                text: `Fee = approved tickets × ₹${fee}. Cap applies only if enabled. Corrections use a signed ticket delta.`,
                tone: 'bg-[#DDF5E6] text-[#157A4B]',
                icon: 'Calculator',
              },
            ].map((item) => (
              <div key={item.step} className="rounded-[24px] border border-[#EDE7DC] bg-[#FBF8F2] p-5">
                <div className="flex items-center justify-between">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-full ${item.tone}`}>
                    <Icon name={item.icon} size={17} />
                  </span>
                  <span className="text-xs font-semibold tracking-[0.16em] text-[#B3A794]">{item.step}</span>
                </div>
                <p className="mt-5 font-semibold text-[#111111]">{item.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#7D7263]">{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        <p className="mt-8 text-center text-xs leading-relaxed text-[#8A7F6F]">
          GST rates, invoicing and statutory treatment are configurable and must be verified with a chartered
          accountant before production use.
        </p>
      </main>
    </div>
  );
};

export default PricingPage;
