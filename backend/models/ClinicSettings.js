const mongoose = require('mongoose');

const GLOBAL_CLINIC_KEY = 'GLOBAL_CLINIC';
const DEFAULT_PAYMENT_INSTRUCTIONS =
  'Please include your Invoice Number or Triage Ticket ID as the bank transfer reference, then upload a clear photo or PDF of your transfer slip.';

/**
 * Singleton Mongoose Schema storing Reality Nursing Care Center's bank transfer
 * account settings for patient and public triage invoice payments.
 */
const clinicSettingsSchema = new mongoose.Schema(
  {
    configKey: {
      type: String,
      default: GLOBAL_CLINIC_KEY,
      unique: true,
      immutable: true,
    },
    bankName: {
      type: String,
      trim: true,
      maxlength: [120, 'Bank name cannot exceed 120 characters'],
      default: '',
    },
    accountName: {
      type: String,
      trim: true,
      maxlength: [150, 'Account name cannot exceed 150 characters'],
      default: 'Reality Nursing Care Center',
    },
    accountNumber: {
      type: String,
      trim: true,
      maxlength: [60, 'Account number cannot exceed 60 characters'],
      default: '',
    },
    branchName: {
      type: String,
      trim: true,
      maxlength: [120, 'Branch name cannot exceed 120 characters'],
      default: '',
    },
    paymentInstructions: {
      type: String,
      trim: true,
      maxlength: [1000, 'Payment instructions cannot exceed 1000 characters'],
      default: DEFAULT_PAYMENT_INSTRUCTIONS,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

/**
 * Retrieves the singleton clinic settings document, initializing it with defaults
 * if it does not yet exist.
 *
 * @async
 * @static
 * @returns {Promise<import('mongoose').Document>} Global clinic settings document.
 */
clinicSettingsSchema.statics.getGlobalSettings = async function () {
  let settings = await this.findOne({ configKey: GLOBAL_CLINIC_KEY });
  if (!settings) {
    settings = await this.create({
      configKey: GLOBAL_CLINIC_KEY,
      accountName: 'Reality Nursing Care Center',
      paymentInstructions: DEFAULT_PAYMENT_INSTRUCTIONS,
    });
  }
  return settings;
};

const ClinicSettings = mongoose.model('ClinicSettings', clinicSettingsSchema);

module.exports = ClinicSettings;
module.exports.GLOBAL_CLINIC_KEY = GLOBAL_CLINIC_KEY;
module.exports.DEFAULT_PAYMENT_INSTRUCTIONS = DEFAULT_PAYMENT_INSTRUCTIONS;
