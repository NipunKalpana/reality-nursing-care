const mongoose = require('mongoose');

const OTP_PURPOSES = ['register', 'login', 'reset', 'nurse-application'];
const OTP_ROLES = ['Patient', 'Nurse', 'Admin'];

/**
 * Mongoose Schema storing 6-digit OTP verification tokens with automatic
 * 10-minute MongoDB TTL expiration and optional pending registration payloads.
 */
const otpVerificationSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email address is required'],
      lowercase: true,
      trim: true,
    },
    otpHash: {
      type: String,
      required: [true, 'OTP hash is required'],
    },
    purpose: {
      type: String,
      enum: {
        values: OTP_PURPOSES,
        message: 'Purpose must be one of: register, login, reset, nurse-application',
      },
      required: true,
    },
    role: {
      type: String,
      enum: {
        values: OTP_ROLES,
        message: 'Role must be one of: Patient, Nurse, Admin',
      },
      required: true,
    },
    pendingPayload: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    failedAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 10 * 60 * 1000),
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.otpHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

otpVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpVerificationSchema.index({ email: 1, purpose: 1, role: 1 });

const OtpVerification = mongoose.model('OtpVerification', otpVerificationSchema);

module.exports = OtpVerification;
module.exports.OTP_PURPOSES = OTP_PURPOSES;
module.exports.OTP_ROLES = OTP_ROLES;
