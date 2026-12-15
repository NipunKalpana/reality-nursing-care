const mongoose = require('mongoose');
const BillingSettings = require('../models/BillingSettings');
const { GLOBAL_BILLING_KEY } = require('../models/BillingSettings');

/**
 * Constructs an Error instance with an explicit HTTP status code.
 *
 * @param {string} message - Human-readable error message.
 * @param {number} statusCode - HTTP status code.
 * @returns {Error & { statusCode: number }} Configured error instance.
 */
const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Checks whether Mongoose currently holds an active database connection.
 *
 * @returns {boolean} True when connected.
 */
const isDatabaseConnected = () => mongoose.connection.readyState === 1;

/**
 * Retrieves the clinic's configurable billing settings (Base Service Charge).
 *
 * @route   GET /api/billing/settings
 * @access  Private (Admin, Nurse)
 * @async
 * @function getBillingSettings
 * @param {import('express').Request} _req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getBillingSettings = async (_req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const settings = await BillingSettings.getGlobalSettings();

    return res.status(200).json({
      success: true,
      data: {
        settings: settings.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Updates the clinic's Base Service Charge (LKR) used in automated invoice generation.
 *
 * @route   PUT /api/billing/settings
 * @access  Private (Admin only)
 * @async
 * @function updateBillingSettings
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const updateBillingSettings = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const { baseServiceCharge } = req.body;
    const parsedCharge = Number(baseServiceCharge);

    if (
      baseServiceCharge === undefined ||
      baseServiceCharge === null ||
      baseServiceCharge === '' ||
      !Number.isFinite(parsedCharge) ||
      parsedCharge < 0
    ) {
      return next(
        createHttpError(
          'Valid non-negative numeric baseServiceCharge (LKR) is required',
          400
        )
      );
    }

    const settings = await BillingSettings.findOneAndUpdate(
      { configKey: GLOBAL_BILLING_KEY },
      {
        $set: {
          baseServiceCharge: Number(parsedCharge.toFixed(2)),
          updatedBy: req.user._id,
        },
        $setOnInsert: {
          configKey: GLOBAL_BILLING_KEY,
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
      }
    );

    return res.status(200).json({
      success: true,
      message: `Base service charge updated to LKR ${Number(
        settings.baseServiceCharge
      ).toLocaleString()}`,
      data: {
        settings: settings.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getBillingSettings,
  updateBillingSettings,
};
