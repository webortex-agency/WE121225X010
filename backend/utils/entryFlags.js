/**
 * Verification flags. These are advisory: they never block a submission. The
 * Admin sees them during review and can still approve, or reject with a reason.
 *
 * Pure function so the rules are testable without a database.
 */
const detectFlags = ({
  entry = {},
  theatre = {},
  previousAverageTickets = null,
  duplicateExists = false,
  slipUploaded = false,
} = {}) => {
  const flags = [];

  const tickets = Number(entry.tickets_sold) || 0;
  const price = Number(entry.ticket_price) || 0;

  // 1. More tickets than the theatre's seats.
  if (theatre.seat_capacity && tickets > Number(theatre.seat_capacity)) {
    flags.push('over_capacity');
  }

  // 2. Ticket price outside the theatre's configured slab.
  const min = theatre.price_slabs?.min;
  const max = theatre.price_slabs?.max;
  if (min !== null && min !== undefined && price < Number(min)) flags.push('price_below_slab');
  if (max !== null && max !== undefined && price > Number(max)) flags.push('price_above_slab');

  // 3. Sudden drop or spike versus this theatre's own previous shows.
  if (previousAverageTickets && previousAverageTickets > 0) {
    const ratio = tickets / previousAverageTickets;
    if (ratio < 0.3) flags.push('sudden_drop');
    if (ratio > 3) flags.push('sudden_spike');
  }

  // 4. Duplicate show (same theatre, movie, date, show).
  if (duplicateExists) flags.push('duplicate_show');

  // 5. Slip uploaded but not yet manually checked.
  if (slipUploaded) flags.push('slip_needs_manual_check');

  return [...new Set(flags)];
};

module.exports = { detectFlags };
