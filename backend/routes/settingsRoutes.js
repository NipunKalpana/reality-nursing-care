const express = require('express');
const {
  getBankSettings,
  updateBankSettings,
} = require('../controllers/clinicSettingsController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * Clinic Settings Routes (Bank Transfer Configuration)
 * Base Path: /api/settings
 */
router.get('/bank', getBankSettings);
router.put('/bank', protect, authorizeRoles('Admin'), updateBankSettings);

module.exports = router;
