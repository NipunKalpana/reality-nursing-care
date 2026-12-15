const mongoose = require('mongoose');

const GLOBAL_BILLING_KEY = 'GLOBAL_BILLING';
const DEFAULT_BASE_SERVICE_CHARGE = 1500;

/**
 * Mongoose Schema storing clinic-wide configurable billing parameters.
 */
const billingSettingsSchema = new mongoose.Schema(
  {
    configKey: {
      type: String,
      default: GLOBAL_BILLING_KEY,
      unique: true,
      immutable: true,
    },
    baseServiceCharge: {
      type: Number,
      required: [true, 'Base service charge is required'],
      min: [0, 'Base service charge cannot be negative'],
      default: DEFAULT_BASE_SERVICE_CHARGE,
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
 * Retrieves the active global billing settings document, initializing it with
 * the default Base Service Charge if it does not yet exist.
 *
 * @async
 * @static
 * @returns {Promise<import('mongoose').Document>} Global billing settings document.
 */
billingSettingsSchema.statics.getGlobalSettings = async function () {
  let settings = await this.findOne({ configKey: GLOBAL_BILLING_KEY });
  if (!settings) {
    settings = await this.create({
      configKey: GLOBAL_BILLING_KEY,
      baseServiceCharge: DEFAULT_BASE_SERVICE_CHARGE,
    });
  }
  return settings;
};

const BillingSettings = mongoose.model('BillingSettings', billingSettingsSchema);

module.exports = BillingSettings;
module.exports.GLOBAL_BILLING_KEY = GLOBAL_BILLING_KEY;
module.exports.DEFAULT_BASE_SERVICE_CHARGE = DEFAULT_BASE_SERVICE_CHARGE;
