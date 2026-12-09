/**
 * Deterministic settlement engine.
 *
 * IMPORTANT: all monetary rules are inputs. Nothing here knows a tax rate or a
 * share split. The caller passes the agreement terms and the GST rule resolved
 * from the database, and every result records the rule version used.
 *
 * Model (documented for the CA):
 *   gross collection
 *     − GST (inclusive: extracted; exclusive: added on top)
 *     = net of GST
 *     − expenses borne before sharing
 *     = share base
 *   The distributor's "take" is the larger of the percentage share, MG and/or
 *   fixed hire, capped at the share base. The producer receives a configurable
 *   cut of the distributor's take; the exhibitor receives the rest.
 *
 * Rounding: half-up to the nearest rupee at each published figure; the
 * exhibitor's figure absorbs the remaining paise so the three shares always
 * add up to the share base.
 */
const crypto = require('crypto');

const roundRupee = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.sign(n) * Math.round(Math.abs(n));
};

const round2 = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
};

const clampNonNegative = (n) => (n < 0 ? 0 : n);

/**
 * Split gross into GST and net. `inclusive` means the ticket price includes
 * GST (the usual case for cinema tickets).
 */
const gstBreakdown = (gross, rate = 0, inclusive = true) => {
  const g = clampNonNegative(Number(gross) || 0);
  const r = clampNonNegative(Number(rate) || 0);
  if (r === 0) return { gross: g, gst: 0, net: g };
  if (inclusive) {
    const gst = roundRupee((g * r) / (1 + r));
    return { gross: g, gst, net: roundRupee(g - gst) };
  }
  const gst = roundRupee(g * r);
  return { gross: g, gst, net: g };
};

/**
 * Pick the applicable GST rule for a ticket price and date.
 * `rules` is an array of {slabMin, slabMax, rate, gstInclusive, effectiveFrom}.
 * Returns null when nothing matches (callers treat null as 0%).
 */
const resolveGstRate = (rules = [], { ticketPrice = 0, date = new Date() } = {}) => {
  const price = Number(ticketPrice) || 0;
  const at = new Date(date).getTime();
  const matches = rules
    .filter((rule) => {
      if (!rule) return false;
      const effective = new Date(rule.effectiveFrom).getTime();
      if (Number.isFinite(effective) && effective > at) return false;
      const min = Number(rule.slabMin) || 0;
      const max = rule.slabMax === null || rule.slabMax === undefined ? Infinity : Number(rule.slabMax);
      return price >= min && price <= max;
    })
    .sort((a, b) => new Date(b.effectiveFrom) - new Date(a.effectiveFrom));
  return matches[0] || null;
};

const pick = (obj, snake, camel) => (obj[snake] !== undefined ? obj[snake] : obj[camel]);

/**
 * Apply week-wise overrides. Terms are cumulative: a week rule starting at
 * week 3 stays in force until a later rule overrides it.
 */
const resolveTermsForWeek = (terms = {}, weekNumber = 1) => {
  const base = {
    type: terms.type || 'percentage',
    exhibitorPercent: Number(pick(terms, 'exhibitor_percent', 'exhibitorPercent')) || 0,
    distributorPercent: Number(pick(terms, 'distributor_percent', 'distributorPercent')) || 0,
    producerSharePercentOfDistributor:
      Number(pick(terms, 'producer_share_percent_of_distributor', 'producerSharePercentOfDistributor')) || 0,
    fixedHire: Number(pick(terms, 'fixed_hire', 'fixedHire')) || 0,
    mgAmount: Number(pick(terms, 'mg_amount', 'mgAmount')) || 0,
  };

  const weeks = terms.week_terms || terms.weekTerms || [];
  const applicable = weeks
    .filter((w) => Number(w.from_week ?? w.fromWeek) <= weekNumber)
    .sort((a, b) => Number(a.from_week ?? a.fromWeek) - Number(b.from_week ?? b.fromWeek));

  applicable.forEach((w) => {
    const fields = {
      type: w.type !== undefined ? w.type : base.type,
      exhibitorPercent: pick(w, 'exhibitor_percent', 'exhibitorPercent'),
      distributorPercent: pick(w, 'distributor_percent', 'distributorPercent'),
      producerSharePercentOfDistributor: pick(
        w,
        'producer_share_percent_of_distributor',
        'producerSharePercentOfDistributor'
      ),
      fixedHire: pick(w, 'fixed_hire', 'fixedHire'),
      mgAmount: pick(w, 'mg_amount', 'mgAmount'),
    };
    Object.entries(fields).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        base[key] = key === 'type' ? value : Number(value);
      }
    });

    // A week override that only states an MG or a fixed hire clearly means
    // that deal type. Without this, `{ from_week: 5, mg_amount: 8000 }` would
    // be silently ignored while the base type is percentage.
    if (w.type === undefined && base.type === 'percentage') {
      const mg = Number(pick(w, 'mg_amount', 'mgAmount')) || 0;
      const fixed = Number(pick(w, 'fixed_hire', 'fixedHire')) || 0;
      if (mg > 0 || fixed > 0) {
        base.type = mg > 0 && fixed > 0 ? 'combination' : mg > 0 ? 'mg' : 'fixed';
      }
    }
  });

  return base;
};

const ruleVersion = (...parts) => {
  const stable = JSON.stringify(parts, (_key, value) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return Object.keys(value)
        .sort()
        .reduce((acc, k) => {
          acc[k] = value[k];
          return acc;
        }, {});
    }
    return value;
  });
  return crypto.createHash('sha256').update(stable).digest('hex').slice(0, 12);
};

/**
 * Compute one settlement.
 *
 * @param {object} input
 * @param {number} input.gross          gross collection for the period
 * @param {number} [input.gstRate]      fraction, e.g. 0.18 (else resolved)
 * @param {boolean} [input.gstInclusive]
 * @param {number} [input.expenses]
 * @param {number} [input.weekNumber]
 * @param {object} input.terms          agreement terms (snake_case or camelCase)
 */
const computeSettlement = (input = {}) => {
  const gross = Number(input.gross);
  if (!Number.isFinite(gross) || gross < 0) {
    throw new Error('gross must be a non-negative number');
  }

  const gstInclusive = input.gstInclusive !== undefined ? Boolean(input.gstInclusive) : true;
  const gstRate = input.gstRate !== undefined ? Number(input.gstRate) || 0 : 0;
  const expenses = clampNonNegative(Number(input.expenses) || 0);
  const weekNumber = Number(input.weekNumber) || 1;

  const gst = gstBreakdown(gross, gstRate, gstInclusive);
  const rawShareBase = roundRupee(gst.net - expenses);
  const shareBase = clampNonNegative(rawShareBase);

  const terms = resolveTermsForWeek(input.terms || {}, weekNumber);

  const distributorPercent = clampNonNegative(terms.distributorPercent);
  const percentageTake = roundRupee((shareBase * distributorPercent) / 100);

  let take = percentageTake;
  switch (terms.type) {
    case 'fixed':
      take = roundRupee(terms.fixedHire);
      break;
    case 'mg':
      take = Math.max(percentageTake, roundRupee(terms.mgAmount));
      break;
    case 'combination':
      take = Math.max(percentageTake, roundRupee(terms.mgAmount), roundRupee(terms.fixedHire));
      break;
    case 'percentage':
    default:
      take = percentageTake;
      break;
  }

  // A take can never exceed what is available, nor be negative.
  take = Math.min(clampNonNegative(take), shareBase);

  const producerShare = roundRupee((take * clampNonNegative(terms.producerSharePercentOfDistributor)) / 100);
  const distributorShare = take - producerShare;
  const exhibitorShare = shareBase - take; // absorbs rounding

  const version = ruleVersion({ terms, gstRate, gstInclusive, weekNumber });

  return {
    gross: roundRupee(gross),
    gst: gst.gst,
    netOfGst: gst.net,
    expenses: roundRupee(expenses),
    rawShareBase,
    shareBase,
    weekNumber,
    termsType: terms.type,
    distributorPercent,
    percentageTake,
    distributorTake: take,
    exhibitorShare,
    distributorShare,
    producerShare,
    totalAllocated: exhibitorShare + distributorShare + producerShare,
    ruleVersion: version,
  };
};

/**
 * Rent-vs-percentage simulator. Given collections, compare a fixed rent deal
 * with a percentage deal and report each party's outcome.
 */
const simulateRentVsPercentage = ({
  collections = [],
  gstRate = 0,
  gstInclusive = true,
  expensesPerCollection = 0,
  fixedRentPerCollection = 0,
  percentageTerms = {},
} = {}) => {
  if (!Array.isArray(collections) || collections.length === 0) {
    throw new Error('collections must be a non-empty array');
  }

  let fixed = { exhibitorShare: 0, distributorShare: 0, producerShare: 0, gst: 0, shareBase: 0 };
  let percentage = { exhibitorShare: 0, distributorShare: 0, producerShare: 0, gst: 0, shareBase: 0 };

  collections.forEach((row) => {
    const gross = Number(row.gross) || 0;

    const rentResult = computeSettlement({
      gross,
      gstRate,
      gstInclusive,
      expenses: expensesPerCollection,
      terms: { type: 'fixed', fixedHire: fixedRentPerCollection },
    });
    fixed = {
      exhibitorShare: fixed.exhibitorShare + rentResult.exhibitorShare,
      distributorShare: fixed.distributorShare + rentResult.distributorShare,
      producerShare: fixed.producerShare + rentResult.producerShare,
      gst: fixed.gst + rentResult.gst,
      shareBase: fixed.shareBase + rentResult.shareBase,
    };

    const pctResult = computeSettlement({
      gross,
      gstRate,
      gstInclusive,
      expenses: expensesPerCollection,
      terms: { ...percentageTerms, type: 'percentage' },
    });
    percentage = {
      exhibitorShare: percentage.exhibitorShare + pctResult.exhibitorShare,
      distributorShare: percentage.distributorShare + pctResult.distributorShare,
      producerShare: percentage.producerShare + pctResult.producerShare,
      gst: percentage.gst + pctResult.gst,
      shareBase: percentage.shareBase + pctResult.shareBase,
    };
  });

  return {
    collections: collections.length,
    fixed,
    percentage,
    delta: {
      exhibitorShare: fixed.exhibitorShare - percentage.exhibitorShare,
      distributorShare: fixed.distributorShare - percentage.distributorShare,
      producerShare: fixed.producerShare - percentage.producerShare,
    },
  };
};

module.exports = {
  roundRupee,
  round2,
  gstBreakdown,
  resolveGstRate,
  resolveTermsForWeek,
  computeSettlement,
  simulateRentVsPercentage,
  ruleVersion,
};
