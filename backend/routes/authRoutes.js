const express = require('express');
const {
  registerUser,
  sendRegistrationOtp,
  verifyRegistrationOtp,
  loginUser,
  verifyLoginOtp,
  sendForgotPasswordOtp,
  resetPasswordWithOtp,
  getUserProfile,
  seedInitialUsers,
  generateNurseInviteCode,
  getNurseInviteCodes,
  revokeNurseInviteCode,
  getRegisteredNurses,
  toggleNurseActiveStatus,
  deleteNurseAccount,
} = require('../controllers/authController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * Authentication, User Onboarding, Admin Nurse Invite Code & Staff Routes
 * Base Path: /api/auth
 */
router.post('/register', registerUser);
router.post('/register/send-otp', sendRegistrationOtp);
router.post('/register/verify-otp', verifyRegistrationOtp);
router.post('/login', loginUser);
router.post('/login/verify-otp', verifyLoginOtp);
router.post('/forgot-password/send-otp', sendForgotPasswordOtp);
router.post('/forgot-password/reset', resetPasswordWithOtp);
router.get('/me', protect, getUserProfile);
router.post('/seed', seedInitialUsers);

router.post('/nurse-codes', protect, authorizeRoles('Admin'), generateNurseInviteCode);
router.get('/nurse-codes', protect, authorizeRoles('Admin'), getNurseInviteCodes);
router.patch(
  '/nurse-codes/:id/revoke',
  protect,
  authorizeRoles('Admin'),
  revokeNurseInviteCode
);

router.get('/nurses', protect, authorizeRoles('Admin'), getRegisteredNurses);
router.patch(
  '/nurses/:id/toggle-status',
  protect,
  authorizeRoles('Admin'),
  toggleNurseActiveStatus
);
router.delete('/nurses/:id', protect, authorizeRoles('Admin'), deleteNurseAccount);

module.exports = router;
