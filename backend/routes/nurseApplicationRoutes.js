const express = require('express');
const {
  sendNurseApplicationOtp,
  submitNurseApplication,
  getNurseApplications,
  approveNurseApplication,
  rejectNurseApplication,
} = require('../controllers/nurseApplicationController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { uploadNurseCertificates } = require('../middleware/uploadMiddleware');

const router = express.Router();

/**
 * Public Nurse Recruitment & Admin Review Routes
 * Base Path: /api/nurse-applications
 */
router.post('/send-otp', sendNurseApplicationOtp);
router.post('/', uploadNurseCertificates, submitNurseApplication);
router.get('/', protect, authorizeRoles('Admin'), getNurseApplications);
router.patch(
  '/:id/approve',
  protect,
  authorizeRoles('Admin'),
  approveNurseApplication
);
router.patch(
  '/:id/reject',
  protect,
  authorizeRoles('Admin'),
  rejectNurseApplication
);

module.exports = router;
