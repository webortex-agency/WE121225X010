/**
 * Platform billing. Pure functions so the rules are easy to review and test.
 *
 * Fee rules (see ASSUMPTIONS.md, needs CA verification):
 * - ₹ per verified (Approved) ticket, configurable per tenant.
 * - Rejected entries are never counted; corrections are counted once.
 * - Minimum per-release fee is optional and off by default.
 * - Enterprise cap is optional and only applies when opted in.
 *   Order: apply the minimum floor first, then the cap, so the cap is a true
 *   ceiling. fee = min(max(tickets × rate, minimum), cap).
 */
const { round2 } = require('./calculations/engine');

const computeMovieFee = ({
  approvedTickets = 0,
  feePerTicket = 0.49,
  capEnabled = false,
  capPerMovie = 199999,
  minimumFeeEnabled = false,
  minimumFeePerRelease = 0,
} = {}) => {
  const tickets = Math.max(0, Math.floor(Number(approvedTickets) || 0));
  const rate = Math.max(0, Number(feePerTicket) || 0);
  const rawFee = round2(tickets * rate);

  let fee = rawFee;
  let minimumApplied = false;
  let capApplied = false;

  if (minimumFeeEnabled && Number(minimumFeePerRelease) > 0) {
    const withMinimum = Math.max(fee, Number(minimumFeePerRelease));
    minimumApplied = withMinimum > fee;
    fee = withMinimum;
  }

  if (capEnabled && Number(capPerMovie) > 0) {
    const capped = Math.min(fee, Number(capPerMovie));
    capApplied = capped < fee;
    fee = capped;
  }

  return {
    approvedTickets: tickets,
    feePerTicket: rate,
    rawFee,
    minimumApplied,
    capApplied,
    finalFee: round2(fee),
  };
};

/**
 * "Run ended" definition: the exhibitor closed the theatre for the movie, or
 * there have been no entries for `idleDays` (default 7). The automatic sweep is
 * a scheduler concern; this predicate is shared by the manual trigger.
 */
const isRunEnded = ({
  closedByExhibitor = false,
  lastEntryDate = null,
  now = new Date(),
  idleDays = 7,
} = {}) => {
  if (closedByExhibitor) return { ended: true, reason: 'theatre_closed' };
  if (!lastEntryDate) return { ended: false, reason: null };
  const last = new Date(lastEntryDate).getTime();
  if (!Number.isFinite(last)) return { ended: false, reason: null };
  const idleMs = Math.max(0, Number(idleDays) || 7) * 24 * 60 * 60 * 1000;
  if (now.getTime() - last >= idleMs) return { ended: true, reason: 'idle_timeout' };
  return { ended: false, reason: null };
};

/**
 * Sum billing for a set of movies. Kept pure so it can back both the tenant
 * dashboard and the founder meter.
 */
const buildBillingMeter = (records = []) =>
  records.reduce(
    (acc, r) => {
      acc.tickets += Number(r.approved_tickets) || 0;
      acc.fee += Number(r.final_fee) || 0;
      if (r.cap_applied) acc.capTriggers += 1;
      acc.movies += 1;
      return acc;
    },
    { tickets: 0, fee: 0, capTriggers: 0, movies: 0 }
  );

module.exports = { computeMovieFee, isRunEnded, buildBillingMeter };
