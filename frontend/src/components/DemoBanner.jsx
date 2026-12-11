import { useEffect, useState } from 'react';
import { API_BASE } from '../utils/api';

/**
 * Always-on demo marker. Sample data must never be mistaken for live business
 * data, so the marker is not dismissible when demo mode is on.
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
    <div className="fixed bottom-4 right-4 z-[1200] flex items-center gap-2 rounded-full bg-[#111111] px-4 py-2.5 text-white shadow-lift">
      <span className="h-2 w-2 rounded-full bg-[#FF4B3E]" />
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em]">Demo data</span>
      <span className="hidden text-xs text-white/60 sm:inline">Sample figures, not live business data</span>
    </div>
  );
};

export default DemoBanner;
