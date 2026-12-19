const { rateLimit } = require('express-rate-limit');

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

const buildRateLimiter = ({ max, message }) =>
  rateLimit({
    windowMs: FIFTEEN_MINUTES_MS,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json({
        success: false,
        message,
      }),
  });

/**
 * Rate limiter for login, registration, and OTP-issuance endpoints (max 10 requests / 15 min per IP).
 */
const authCredentialLimiter = buildRateLimiter({
  max: 10,
  message: 'Too many authentication requests. Please try again after 15 minutes.',
});

/**
 * Strict rate limiter for OTP verification and password-reset completion endpoints (max 8 attempts / 15 min per IP).
 */
const otpVerificationLimiter = buildRateLimiter({
  max: 8,
  message: 'Too many verification attempts. Please wait 15 minutes before retrying.',
});

/**
 * Rate limiter for public triage status lookup and public payment slip uploads (max 15 requests / 15 min per IP).
 */
const publicTriageLookupLimiter = buildRateLimiter({
  max: 15,
  message: 'Too many status lookup requests. Please try again after 15 minutes.',
});

module.exports = {
  authCredentialLimiter,
  otpVerificationLimiter,
  publicTriageLookupLimiter,
};
