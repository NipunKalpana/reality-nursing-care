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
const {
  authCredentialLimiter,
  otpVerificationLimiter,
} = require('../middleware/rateLimitMiddleware');

const router = express.Router();

/**
 * Authentication, User Onboarding, Admin Nurse Invite Code & Staff Routes
 * Base Path: /api/auth
 */
router.post('/register', authCredentialLimiter, registerUser);
router.post('/register/send-otp', authCredentialLimiter, sendRegistrationOtp);
router.post('/register/verify-otp', otpVerificationLimiter, verifyRegistrationOtp);
router.post('/login', authCredentialLimiter, loginUser);
router.post('/login/verify-otp', otpVerificationLimiter, verifyLoginOtp);
router.post('/forgot-password/send-otp', authCredentialLimiter, sendForgotPasswordOtp);
router.post('/forgot-password/reset', otpVerificationLimiter, resetPasswordWithOtp);
router.get('/me', protect, getUserProfile);
if (process.env.NODE_ENV !== 'production') {
  router.post('/seed', seedInitialUsers);
}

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
