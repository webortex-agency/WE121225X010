const express = require('express');
const router = express.Router();

// Public metadata used by the login, pricing and demo banner screens.
router.get('/', (_req, res) => {
  res.json({
    product: 'MEDMS',
    demo_mode: process.env.DEMO_MODE === 'true',
    platform_fee_per_ticket: Number(process.env.PLATFORM_FEE_PER_TICKET) || 0.49,
    enterprise_cap: 199999,
    platform_gstin_configured: Boolean(process.env.PLATFORM_GSTIN),
  });
});

router.get('/healthz', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

module.exports = router;
