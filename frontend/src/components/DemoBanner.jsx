import { useEffect, useState } from 'react';
import { API_BASE } from '../utils/api';

/**
 * Always-on demo banner. Sample data must never be mistaken for live business
 * data, so this banner is not dismissible when demo mode is on.
 */
const DemoBanner = () => {
  const [demo, setDemo] = useState(() => localStorage.getItem('medms_demo') === 'true');

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/meta`)
      .then((res) => (res.ok ? res.json() : null))
      .then((meta) => {
        if (cancelled || !meta) return;
        if (meta.demo_mode) {
          localStorage.setItem('medms_demo', 'true');
          setDemo(true);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!demo) return null;

  return (
    <div className="sticky top-0 z-50 bg-amber-400 text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-2 text-center text-xs font-semibold tracking-wide sm:text-sm">
        DEMO DATA — sample theatres, movies and figures. Not live business data.
      </div>
    </div>
  );
};

export default DemoBanner;
