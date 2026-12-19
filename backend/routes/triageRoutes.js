const express = require('express');
const {
  submitTriageRequest,
  checkTriageStatus,
  submitPublicPaymentSlip,
  getMyTriageTickets,
  getAllTriageTickets,
  approveTriageTicket,
  rejectTriageTicket,
} = require('../controllers/triageController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  uploadWoundPhoto,
  uploadPaymentSlip,
} = require('../middleware/uploadMiddleware');
const { publicTriageLookupLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

/**
 * Public Patient Triage, Status Lookup & Admin Approval Routes
 * Base Path: /api/triage
 */
router.get('/status', publicTriageLookupLimiter, checkTriageStatus);
router.post(
  '/public-payment-slip',
  publicTriageLookupLimiter,
  uploadPaymentSlip,
  submitPublicPaymentSlip
);
router.get('/my', protect, authorizeRoles('Patient'), getMyTriageTickets);
router.post('/', uploadWoundPhoto, submitTriageRequest);
router.get('/', protect, authorizeRoles('Admin'), getAllTriageTickets);
router.patch('/:id/approve', protect, authorizeRoles('Admin'), approveTriageTicket);
router.patch('/:id/reject', protect, authorizeRoles('Admin'), rejectTriageTicket);

module.exports = router;
