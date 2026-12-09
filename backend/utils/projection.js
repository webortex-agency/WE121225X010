/**
 * Illustrative revenue projection for the founder desk.
 * Scenario multipliers are explicit inputs, not hidden constants.
 */
const projectRevenue = ({
  activeTenants = 0,
  averageMoviesPerTenant = 1,
  averageTicketsPerMovie = 0,
  feePerTicket = 0.49,
  capEnabled = false,
  capPerMovie = 199999,
  scenarios = { conservative: 0.6, realistic: 1, optimistic: 1.5 },
} = {}) => {
  const baseTickets = Math.max(0, activeTenants) * Math.max(0, averageMoviesPerTenant) * Math.max(0, averageTicketsPerMovie);
  const perMovieFee = (tickets) => {
    const fee = tickets * feePerTicket;
    return capEnabled ? Math.min(fee, capPerMovie) : fee;
  };

  const build = (multiplier) => {
    const tickets = baseTickets * multiplier;
    const movies = Math.max(0, activeTenants) * Math.max(0, averageMoviesPerTenant);
    // Apply the cap per movie by dividing evenly, then multiplying back.
    const perMovieTickets = movies > 0 ? tickets / movies : 0;
    const fee = movies > 0 ? perMovieFee(perMovieTickets) * movies : 0;
    return { multiplier, tickets: Math.round(tickets), revenue: Math.round(fee * 100) / 100 };
  };

  return {
    assumptions: { activeTenants, averageMoviesPerTenant, averageTicketsPerMovie, feePerTicket, capEnabled, capPerMovie },
    conservative: build(scenarios.conservative),
    realistic: build(scenarios.realistic),
    optimistic: build(scenarios.optimistic),
  };
};

module.exports = { projectRevenue };
