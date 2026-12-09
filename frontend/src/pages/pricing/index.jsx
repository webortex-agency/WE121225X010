import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getMeta } from '../../utils/api';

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
    <div className="min-h-screen bg-slate-50">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <Link to="/" className="text-lg font-semibold text-slate-900">
          MEDMS
        </Link>
        <Link
          to="/"
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
        >
          Sign in
        </Link>
      </header>

      <main className="mx-auto max-w-5xl px-6 pb-20">
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Simple, usage-based pricing</p>
          <h1 className="mt-3 text-4xl font-bold text-slate-900">Pay only for verified tickets</h1>
          <p className="mx-auto mt-4 max-w-2xl text-slate-600">
            No seat licences. No setup fee. Your platform fee is calculated from Approved show entries,
            and rejected entries are never billed.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Platform fee</p>
            <p className="mt-2 text-4xl font-bold text-slate-900">₹{fee}</p>
            <p className="mt-1 text-sm text-slate-500">per verified ticket</p>
            <ul className="mt-6 space-y-2 text-sm text-slate-600">
              <li>✓ Rejected entries never billed</li>
              <li>✓ Corrections billed once, as a delta</li>
              <li>✓ No minimum by default</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Enterprise cap</p>
            <p className="mt-2 text-4xl font-bold text-slate-900">{formatINR(cap)}</p>
            <p className="mt-1 text-sm text-slate-500">per movie, only if you opt in</p>
            <ul className="mt-6 space-y-2 text-sm text-slate-600">
              <li>✓ Off by default</li>
              <li>✓ Protects large releases</li>
              <li>✓ Configured per distributor</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 shadow-sm">
            <p className="text-sm font-medium text-emerald-800">Example</p>
            <p className="mt-2 text-4xl font-bold text-emerald-900">{formatINR(exampleFee)}</p>
            <p className="mt-1 text-sm text-emerald-800">
              {exampleTickets.toLocaleString('en-IN')} verified tickets × ₹{fee}
            </p>
            <ul className="mt-6 space-y-2 text-sm text-emerald-800">
              <li>✓ Fee is on platform usage</li>
              <li>✓ Tax treatment configurable</li>
              <li>✓ Exportable CSV + invoices</li>
            </ul>
          </div>
        </div>

        <section className="mt-12 rounded-2xl border border-slate-200 bg-white p-8">
          <h2 className="text-xl font-semibold text-slate-900">How the fee is counted</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div>
              <p className="font-medium text-slate-900">1. Exhibitor submits</p>
              <p className="mt-1 text-sm text-slate-600">
                Movie, ticket price and tickets sold — a three-input form, available in English, Telugu and Tamil.
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-900">2. Admin verifies</p>
              <p className="mt-1 text-sm text-slate-600">
                Each entry is Approved or Rejected. Approved entries lock and form the Verified Books.
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-900">3. Platform bills</p>
              <p className="mt-1 text-sm text-slate-600">
                Fee = approved tickets × ₹{fee}. Cap applies only if enabled. Corrections use a signed ticket delta.
              </p>
            </div>
          </div>
        </section>

        <p className="mt-8 text-center text-xs text-slate-500">
          GST rates, invoicing and statutory treatment are configurable and must be verified with a chartered
          accountant before production use.
        </p>
      </main>
    </div>
  );
};

export default PricingPage;
