/**
 * Documented calculation fixtures. These are intended for a chartered
 * accountant to read alongside `engine.js`. Each case states the inputs and the
 * exact expected split.
 *
 * Conventions: GST rates are fractions (0.18 = 18%). `inclusive` means GST is
 * extracted from the gross; otherwise it is added on top and does not reduce
 * the share base. All shares are whole rupees and always add up to shareBase.
 */
const fixtures = [
  {
    name: 'percentage 60/40 plain',
    input: { gross: 10000, gstRate: 0, terms: { type: 'percentage', distributorPercent: 60, exhibitorPercent: 40 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 4000, distributorShare: 6000, producerShare: 0 },
  },
  {
    name: 'percentage 60/40 with inclusive GST 18%',
    input: { gross: 10000, gstRate: 0.18, gstInclusive: true, terms: { type: 'percentage', distributorPercent: 60, exhibitorPercent: 40 } },
    expected: { gst: 1525, netOfGst: 8475, shareBase: 8475, exhibitorShare: 3390, distributorShare: 5085, producerShare: 0 },
  },
  {
    name: 'fixed hire 5000',
    input: { gross: 10000, gstRate: 0, terms: { type: 'fixed', fixedHire: 5000 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 5000, distributorShare: 5000, producerShare: 0 },
  },
  {
    name: 'fixed hire with producer 20% of distributor',
    input: { gross: 10000, gstRate: 0, terms: { type: 'fixed', fixedHire: 5000, producerSharePercentOfDistributor: 20 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 5000, distributorShare: 4000, producerShare: 1000 },
  },
  {
    name: 'MG floor beats percentage',
    input: { gross: 10000, gstRate: 0, terms: { type: 'mg', mgAmount: 6000, distributorPercent: 50, exhibitorPercent: 50 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 4000, distributorShare: 6000, producerShare: 0 },
  },
  {
    name: 'percentage beats MG floor',
    input: { gross: 10000, gstRate: 0, terms: { type: 'mg', mgAmount: 6000, distributorPercent: 70, exhibitorPercent: 30 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 3000, distributorShare: 7000, producerShare: 0 },
  },
  {
    name: 'MG above collection is capped at share base',
    input: { gross: 10000, gstRate: 0, terms: { type: 'mg', mgAmount: 20000, distributorPercent: 60, exhibitorPercent: 40 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 0, distributorShare: 10000, producerShare: 0 },
  },
  {
    name: 'zero collection',
    input: { gross: 0, gstRate: 0, terms: { type: 'percentage', distributorPercent: 60, exhibitorPercent: 40 } },
    expected: { gst: 0, netOfGst: 0, shareBase: 0, exhibitorShare: 0, distributorShare: 0, producerShare: 0 },
  },
  {
    name: 'expenses reduce share base',
    input: { gross: 10000, expenses: 2000, gstRate: 0, terms: { type: 'percentage', distributorPercent: 60, exhibitorPercent: 40 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 8000, exhibitorShare: 3200, distributorShare: 4800, producerShare: 0 },
  },
  {
    name: 'week-wise 50/50 in week 2',
    input: {
      gross: 10000,
      weekNumber: 2,
      gstRate: 0,
      terms: {
        type: 'percentage', distributorPercent: 60, exhibitorPercent: 40,
        week_terms: [{ from_week: 2, distributor_percent: 50, exhibitor_percent: 50 }],
      },
    },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 5000, distributorShare: 5000, producerShare: 0 },
  },
  {
    name: 'week-wise fixed hire in week 3',
    input: {
      gross: 10000,
      weekNumber: 3,
      gstRate: 0,
      terms: {
        type: 'percentage', distributorPercent: 60, exhibitorPercent: 40,
        week_terms: [{ from_week: 3, type: 'fixed', fixed_hire: 4500 }],
      },
    },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 5500, distributorShare: 4500, producerShare: 0 },
  },
  {
    name: 'combination takes max of percentage, MG and fixed',
    input: { gross: 10000, gstRate: 0, terms: { type: 'combination', distributorPercent: 50, mgAmount: 6000, fixedHire: 5500 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 4000, distributorShare: 6000, producerShare: 0 },
  },
  {
    name: 'rounding half-up on distributor share',
    input: { gross: 10001, gstRate: 0, terms: { type: 'percentage', distributorPercent: 60, exhibitorPercent: 40 } },
    expected: { gst: 0, netOfGst: 10001, shareBase: 10001, exhibitorShare: 4000, distributorShare: 6001, producerShare: 0 },
  },
  {
    name: 'GST 12% inclusive',
    input: { gross: 10000, gstRate: 0.12, gstInclusive: true, terms: { type: 'percentage', distributorPercent: 60, exhibitorPercent: 40 } },
    expected: { gst: 1071, netOfGst: 8929, shareBase: 8929, exhibitorShare: 3572, distributorShare: 5357, producerShare: 0 },
  },
  {
    name: 'producer 33% of distributor share',
    input: { gross: 10000, gstRate: 0, terms: { type: 'percentage', distributorPercent: 60, exhibitorPercent: 40, producerSharePercentOfDistributor: 33 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 4000, distributorShare: 4020, producerShare: 1980 },
  },
  {
    name: 'distributor 100%',
    input: { gross: 10000, gstRate: 0, terms: { type: 'percentage', distributorPercent: 100 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 0, distributorShare: 10000, producerShare: 0 },
  },
  {
    name: 'exhibitor keeps everything',
    input: { gross: 10000, gstRate: 0, terms: { type: 'percentage', distributorPercent: 0 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 10000, distributorShare: 0, producerShare: 0 },
  },
  {
    name: 'fixed hire above collection is capped',
    input: { gross: 10000, gstRate: 0, terms: { type: 'fixed', fixedHire: 20000 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 0, distributorShare: 10000, producerShare: 0 },
  },
  {
    name: 'expenses wipe out share base',
    input: { gross: 10000, expenses: 10000, gstRate: 0, terms: { type: 'percentage', distributorPercent: 60 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 0, exhibitorShare: 0, distributorShare: 0, producerShare: 0 },
  },
  {
    name: 'GST exclusive adds on top',
    input: { gross: 10000, gstRate: 0.18, gstInclusive: false, terms: { type: 'percentage', distributorPercent: 60, exhibitorPercent: 40 } },
    expected: { gst: 1800, netOfGst: 10000, shareBase: 10000, exhibitorShare: 4000, distributorShare: 6000, producerShare: 0 },
  },
  {
    name: '50/50 split',
    input: { gross: 10000, gstRate: 0, terms: { type: 'percentage', distributorPercent: 50, exhibitorPercent: 50 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 5000, distributorShare: 5000, producerShare: 0 },
  },
  {
    name: 'MG equal to percentage',
    input: { gross: 10000, gstRate: 0, terms: { type: 'mg', mgAmount: 5000, distributorPercent: 50 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 5000, distributorShare: 5000, producerShare: 0 },
  },
  {
    name: 'combination with producer cut',
    input: { gross: 10000, gstRate: 0, terms: { type: 'combination', distributorPercent: 60, mgAmount: 3000, fixedHire: 2000, producerSharePercentOfDistributor: 10 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 4000, distributorShare: 5400, producerShare: 600 },
  },
  {
    name: 'fixed hire with inclusive GST',
    input: { gross: 10000, gstRate: 0.18, gstInclusive: true, terms: { type: 'fixed', fixedHire: 4000 } },
    expected: { gst: 1525, netOfGst: 8475, shareBase: 8475, exhibitorShare: 4475, distributorShare: 4000, producerShare: 0 },
  },
  {
    name: 'negative expenses treated as zero',
    input: { gross: 10000, expenses: -500, gstRate: 0, terms: { type: 'percentage', distributorPercent: 60 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 4000, distributorShare: 6000, producerShare: 0 },
  },
  {
    name: 'large collection rounding',
    input: { gross: 99999, gstRate: 0, terms: { type: 'percentage', distributorPercent: 60 } },
    expected: { gst: 0, netOfGst: 99999, shareBase: 99999, exhibitorShare: 40000, distributorShare: 59999, producerShare: 0 },
  },
  {
    name: 'week-wise MG in week 5',
    input: {
      gross: 10000,
      weekNumber: 5,
      gstRate: 0,
      terms: {
        type: 'percentage', distributorPercent: 50,
        week_terms: [{ from_week: 5, mg_amount: 8000 }],
      },
    },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 2000, distributorShare: 8000, producerShare: 0 },
  },
  {
    name: 'expenses with percentage',
    input: { gross: 5000, expenses: 1000, gstRate: 0, terms: { type: 'percentage', distributorPercent: 60 } },
    expected: { gst: 0, netOfGst: 5000, shareBase: 4000, exhibitorShare: 1600, distributorShare: 2400, producerShare: 0 },
  },
  {
    name: 'MG with expenses',
    input: { gross: 10000, expenses: 1000, gstRate: 0, terms: { type: 'mg', mgAmount: 7000, distributorPercent: 60 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 9000, exhibitorShare: 2000, distributorShare: 7000, producerShare: 0 },
  },
  {
    name: 'combination capped by base',
    input: { gross: 10000, gstRate: 0, terms: { type: 'combination', distributorPercent: 60, mgAmount: 9000, fixedHire: 8000 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 1000, distributorShare: 9000, producerShare: 0 },
  },
  {
    name: 'odd gross 50/50 rounding',
    input: { gross: 7777, gstRate: 0, terms: { type: 'percentage', distributorPercent: 50 } },
    expected: { gst: 0, netOfGst: 7777, shareBase: 7777, exhibitorShare: 3888, distributorShare: 3889, producerShare: 0 },
  },
  {
    name: 'fixed hire with producer receiving 100%',
    input: { gross: 10000, gstRate: 0, terms: { type: 'fixed', fixedHire: 5000, producerSharePercentOfDistributor: 100 } },
    expected: { gst: 0, netOfGst: 10000, shareBase: 10000, exhibitorShare: 5000, distributorShare: 0, producerShare: 5000 },
  },
];

const gstSlabFixtures = [
  {
    name: '18% slab applies to a ₹200 ticket after the effective date',
    rules: [
      { slabMin: 0, slabMax: 99, rate: 0.12, gstInclusive: true, effectiveFrom: '2024-01-01' },
      { slabMin: 100, slabMax: 300, rate: 0.18, gstInclusive: true, effectiveFrom: '2024-01-01' },
    ],
    query: { ticketPrice: 200, date: '2025-06-01' },
    expectedRate: 0.18,
  },
  {
    name: '12% slab applies to a ₹100 ticket',
    rules: [
      { slabMin: 0, slabMax: 99, rate: 0.12, gstInclusive: true, effectiveFrom: '2024-01-01' },
      { slabMin: 100, slabMax: 300, rate: 0.18, gstInclusive: true, effectiveFrom: '2024-01-01' },
    ],
    query: { ticketPrice: 100, date: '2025-06-01' },
    expectedRate: 0.18,
  },
  {
    name: 'a rate effective in the future is ignored',
    rules: [
      { slabMin: 0, slabMax: null, rate: 0.12, gstInclusive: true, effectiveFrom: '2024-01-01' },
      { slabMin: 0, slabMax: null, rate: 0.18, gstInclusive: true, effectiveFrom: '2030-01-01' },
    ],
    query: { ticketPrice: 150, date: '2025-06-01' },
    expectedRate: 0.12,
  },
  {
    name: 'no matching slab returns null',
    rules: [{ slabMin: 0, slabMax: 99, rate: 0.12, gstInclusive: true, effectiveFrom: '2024-01-01' }],
    query: { ticketPrice: 500, date: '2025-06-01' },
    expectedRate: null,
  },
];

module.exports = { fixtures, gstSlabFixtures };
