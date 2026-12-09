const express = require('express');
const router = express.Router();
const {
  listTenants,
  tenantUsage,
  onboardDistributor,
  resetAdminPassword,
  trends,
  projection,
} = require('../controllers/founderController');
const { protect, founder } = require('../middleware/authMiddleware');

router.use(protect, founder);

router.get('/tenants', listTenants);
router.post('/tenants/onboard', onboardDistributor);
router.post('/tenants/:id/reset-admin-password', resetAdminPassword);
router.get('/tenants/:id/usage', tenantUsage);
router.get('/trends', trends);
router.get('/projection', projection);

module.exports = router;
