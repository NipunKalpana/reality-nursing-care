const crypto = require('crypto');
const OtpVerification = require('../models/OtpVerification');

const MAX_OTP_FAILED_ATTEMPTS = 5;
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

const createOtpHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Generates a cryptographically random 6-digit numeric OTP string using CSPRNG.
 *
 * @returns {string} Zero-padded 6-digit OTP code.
 */
const generateSixDigitOtp = () =>
  crypto.randomInt(0, 1000000).toString().padStart(6, '0');

/**
 * Computes a SHA-256 hex digest for an OTP code.
 *
 * @param {string} otpCode - Plaintext 6-digit OTP.
 * @returns {string} Hex digest.
 */
const hashOtpCode = (otpCode) =>
  crypto.createHash('sha256').update(String(otpCode || '').trim()).digest('hex');

/**
 * Issues and persists a fresh 6-digit OTP verification record, replacing any prior OTPs
 * for the same email, purpose, and role.
 *
 * @async
 * @param {object} params - OTP parameters.
 * @param {string} params.email - Normalized email address.
 * @param {'register'|'login'|'reset'|'nurse-application'} params.purpose - Flow purpose.
 * @param {'Patient'|'Nurse'|'Admin'} params.role - Portal role.
 * @param {object|null} [params.pendingPayload=null] - Deferred registration data.
 * @returns {Promise<string>} Plaintext 6-digit OTP code.
 */
const issueOtpRecord = async ({ email, purpose, role, pendingPayload = null }) => {
  const latestOtp = await OtpVerification.findOne({ email }).sort({ createdAt: -1 });
  if (latestOtp && latestOtp.createdAt) {
    const elapsedMs = Date.now() - new Date(latestOtp.createdAt).getTime();
    if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.max(
        1,
        Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000)
      );
      throw createOtpHttpError(
        `Please wait ${waitSeconds} second(s) before requesting another verification code.`,
        429
      );
    }
  }

  await OtpVerification.deleteMany({ email, purpose, role });
  const otpCode = generateSixDigitOtp();
  await OtpVerification.create({
    email,
    otpHash: hashOtpCode(otpCode),
    purpose,
    role,
    pendingPayload,
    failedAttempts: 0,
    expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
  });
  return otpCode;
};

/**
 * Validates a submitted 6-digit OTP against the stored OtpVerification record.
 * Automatically invalidates (deletes) the OTP after 5 failed verification attempts.
 *
 * @async
 * @param {object} params - Verification lookup parameters.
 * @param {string} params.email - Normalized email address.
 * @param {string} params.otp - Submitted 6-digit OTP.
 * @param {'register'|'login'|'reset'|'nurse-application'} params.purpose - Flow purpose.
 * @param {'Patient'|'Nurse'|'Admin'} [params.role] - Expected role.
 * @returns {Promise<import('mongoose').Document>} Matching OTP verification document.
 */
const verifyOtpRecord = async ({ email, otp, purpose, role }) => {
  const cleanOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    throw createOtpHttpError('Please enter a valid 6-digit verification code', 400);
  }

  const filter = { email, purpose };
  if (role) {
    filter.role = role;
  }

  const record = await OtpVerification.findOne(filter).sort({ createdAt: -1 });
  if (!record) {
    throw createOtpHttpError(
      'Verification code not found or expired. Please request a new code.',
      400
    );
  }

  if (new Date(record.expiresAt).getTime() <= Date.now()) {
    await OtpVerification.deleteOne({ _id: record._id }).catch(() => {});
    throw createOtpHttpError(
      'Verification code has expired. Please request a new code.',
      400
    );
  }

  if ((record.failedAttempts || 0) >= MAX_OTP_FAILED_ATTEMPTS) {
    await OtpVerification.deleteOne({ _id: record._id }).catch(() => {});
    throw createOtpHttpError(
      'Too many failed verification attempts. This code has been invalidated; please request a new code.',
      429
    );
  }

  const submittedHashBuf = Buffer.from(hashOtpCode(cleanOtp), 'utf8');
  const storedHashBuf = Buffer.from(record.otpHash, 'utf8');
  if (
    submittedHashBuf.length !== storedHashBuf.length ||
    !crypto.timingSafeEqual(submittedHashBuf, storedHashBuf)
  ) {
    const updatedRecord = await OtpVerification.findByIdAndUpdate(
      record._id,
      { $inc: { failedAttempts: 1 } },
      { new: true }
    );

    if (!updatedRecord || updatedRecord.failedAttempts >= MAX_OTP_FAILED_ATTEMPTS) {
      await OtpVerification.deleteOne({ _id: record._id }).catch(() => {});
      throw createOtpHttpError(
        'Too many failed verification attempts. This code has been invalidated; please request a new code.',
        429
      );
    }

    throw createOtpHttpError('Invalid verification code. Please check and try again.', 401);
  }

  return record;
};

module.exports = {
  MAX_OTP_FAILED_ATTEMPTS,
  OTP_EXPIRY_MS,
  OTP_RESEND_COOLDOWN_MS,
  generateSixDigitOtp,
  hashOtpCode,
  issueOtpRecord,
  verifyOtpRecord,
};
