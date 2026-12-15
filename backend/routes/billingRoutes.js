const express = require('express');
const {
  getBillingSettings,
  updateBillingSettings,
} = require('../controllers/billingSettingsController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * Clinic Billing Configuration Routes
 * Base Path: /api/billing
 */
router.get('/settings', protect, authorizeRoles('Admin', 'Nurse'), getBillingSettings);
router.put('/settings', protect, authorizeRoles('Admin'), updateBillingSettings);

module.exports = router;
