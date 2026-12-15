const express = require('express');
const {
  createWoundAssessment,
  getPatientWoundHistory,
} = require('../controllers/woundController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { uploadWoundPhoto } = require('../middleware/uploadMiddleware');

const router = express.Router();

/**
 * Clinical Wound Assessment & Healing Progress Routes
 * Base Path: /api/wounds
 */
router.post(
  '/',
  protect,
  authorizeRoles('Nurse', 'Admin'),
  uploadWoundPhoto,
  createWoundAssessment
);
router.get('/patient/:patientId', protect, getPatientWoundHistory);

module.exports = router;
