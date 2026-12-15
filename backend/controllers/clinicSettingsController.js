const mongoose = require('mongoose');
const ClinicSettings = require('../models/ClinicSettings');
const { GLOBAL_CLINIC_KEY } = require('../models/ClinicSettings');

const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isDatabaseConnected = () => mongoose.connection.readyState === 1;

/**
 * Retrieves Reality Nursing Care Center's configured bank transfer details.
 *
 * @route   GET /api/settings/bank
 * @access  Public
 * @async
 * @function getBankSettings
 * @param {import('express').Request} _req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getBankSettings = async (_req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const settings = await ClinicSettings.getGlobalSettings();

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
 * Updates Reality Nursing Care Center's bank transfer account details.
 *
 * @route   PUT /api/settings/bank
 * @access  Private (Admin only)
 * @async
 * @function updateBankSettings
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const updateBankSettings = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const {
      bankName = '',
      accountName = '',
      accountNumber = '',
      branchName = '',
      paymentInstructions = '',
    } = req.body || {};

    if (!String(bankName).trim() || !String(accountName).trim() || !String(accountNumber).trim()) {
      return next(
        createHttpError(
          'Bank Name, Account Name, and Account Number are required',
          400
        )
      );
    }

    const settings = await ClinicSettings.findOneAndUpdate(
      { configKey: GLOBAL_CLINIC_KEY },
      {
        $set: {
          bankName: String(bankName).trim(),
          accountName: String(accountName).trim(),
          accountNumber: String(accountNumber).trim(),
          branchName: String(branchName || '').trim(),
          paymentInstructions: String(paymentInstructions || '').trim(),
          updatedBy: req.user._id,
        },
        $setOnInsert: {
          configKey: GLOBAL_CLINIC_KEY,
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
      message: 'Clinic bank transfer details updated successfully',
      data: {
        settings: settings.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getBankSettings,
  updateBankSettings,
};
