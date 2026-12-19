const mongoose = require('mongoose');
const Invoice = require('../models/Invoice');
const {
  resolveUploadedFileUrl,
  removeUploadedFileQuietly,
} = require('../middleware/uploadMiddleware');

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
 * Aggregates revenue totals across a list of serialized invoices.
 *
 * @param {Array<{ totalAmount: number, isPaidLock: boolean }>} invoices - Invoice records.
 * @returns {{
 *   totalRevenue: number,
 *   paidRevenue: number,
 *   pendingReceivables: number,
 *   totalCount: number,
 *   paidCount: number,
 *   unpaidCount: number
 * }} Financial summary KPIs.
 */
const computeRevenueMetrics = (invoices) => {
  let totalRevenue = 0;
  let paidRevenue = 0;
  let pendingReceivables = 0;
  let paidCount = 0;
  let unpaidCount = 0;

  for (const inv of invoices) {
    const amount = Number(inv.totalAmount) || 0;
    totalRevenue += amount;
    if (inv.isPaidLock) {
      paidRevenue += amount;
      paidCount += 1;
    } else {
      pendingReceivables += amount;
      unpaidCount += 1;
    }
  }

  return {
    totalRevenue: Number(totalRevenue.toFixed(2)),
    paidRevenue: Number(paidRevenue.toFixed(2)),
    pendingReceivables: Number(pendingReceivables.toFixed(2)),
    totalCount: invoices.length,
    paidCount,
    unpaidCount,
  };
};

/**
 * Retrieves all clinical invoices populated with patient and appointment context,
 * together with aggregated revenue metrics (SRS REQ-REP-001 & REQ-REP-002).
 *
 * @route   GET /api/invoices
 * @access  Private (Admin only)
 * @async
 * @function getAllInvoices
 * @param {import('express').Request} _req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getAllInvoices = async (_req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const docs = await Invoice.find()
      .sort({ createdAt: -1 })
      .populate('patientId', 'name email currentRegion')
      .populate({
        path: 'appointmentId',
        select: 'appointmentDateTime visitType routeRegion status assignedNurseId',
        populate: {
          path: 'assignedNurseId',
          select: 'name registrationNumber',
        },
      });

    const invoices = docs.map((doc) => doc.toJSON());
    const metrics = computeRevenueMetrics(invoices);

    return res.status(200).json({
      success: true,
      count: invoices.length,
      data: {
        invoices,
        metrics,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Retrieves personal billing invoices belonging to the authenticated patient.
 *
 * @route   GET /api/invoices/my
 * @access  Private (Patient)
 * @async
 * @function getMyInvoices
 * @param {import('express').Request} req - Express request object containing `req.user`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getMyInvoices = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const docs = await Invoice.find({ patientId: req.user._id })
      .sort({ createdAt: -1 })
      .populate({
        path: 'appointmentId',
        select: 'appointmentDateTime visitType routeRegion status assignedNurseId',
        populate: {
          path: 'assignedNurseId',
          select: 'name registrationNumber',
        },
      });

    const invoices = docs.map((doc) => doc.toJSON());

    return res.status(200).json({
      success: true,
      count: invoices.length,
      data: {
        invoices,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Marks an unpaid invoice as paid and permanently locks it against further edits
 * (`isPaidLock = true`). Any attempt to modify an already-locked invoice is
 * rejected with 403 Forbidden per SRS Section 5.5 Business Rules.
 *
 * @route   PATCH /api/invoices/:id/pay
 * @access  Private (Admin only)
 * @async
 * @function markInvoicePaid
 * @param {import('express').Request} req - Express request object containing `:id`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const markInvoicePaid = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return next(createHttpError('Invalid invoice identifier', 400));
    }

    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return next(createHttpError('Invoice not found', 404));
    }

    if (invoice.isPaidLock) {
      return next(
        createHttpError(
          'Invoice is permanently paid and locked against modification (SRS Section 5.5)',
          403
        )
      );
    }

    invoice.isPaidLock = true;
    invoice.paymentStatus = 'Paid';
    if (!invoice.paymentMethod) {
      invoice.paymentMethod = invoice.paymentSlipUrl ? 'Bank Transfer' : 'Cash';
    }
    invoice.paidAt = new Date();
    await invoice.save();

    await invoice.populate('patientId', 'name email currentRegion');
    await invoice.populate({
      path: 'appointmentId',
      select: 'appointmentDateTime visitType routeRegion status assignedNurseId',
      populate: {
        path: 'assignedNurseId',
        select: 'name registrationNumber',
      },
    });

    return res.status(200).json({
      success: true,
      message: `Invoice ${invoice.invoiceNumber} marked as paid and locked`,
      data: {
        invoice: invoice.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Uploads a bank transfer payment slip (.pdf/.jpg/.jpeg/.png) for an unpaid invoice
 * from an authenticated Patient (for their own invoice) or Admin.
 *
 * @route   POST /api/invoices/:id/upload-slip
 * @access  Private (Patient owner or Admin)
 * @async
 * @function uploadInvoicePaymentSlip
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const uploadInvoicePaymentSlip = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      await removeUploadedFileQuietly(req.file);
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      await removeUploadedFileQuietly(req.file);
      return next(createHttpError('Invalid invoice identifier', 400));
    }

    if (!req.file) {
      return next(
        createHttpError(
          'Bank transfer slip file (.pdf, .jpg, .jpeg, or .png) is required',
          400
        )
      );
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return next(createHttpError('Invalid invoice identifier', 400));
    }

    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      await removeUploadedFileQuietly(req.file);
      return next(createHttpError('Invoice not found', 404));
    }

    if (
      req.user.role === 'Patient' &&
      (!invoice.patientId ||
        invoice.patientId.toString() !== req.user._id.toString())
    ) {
      await removeUploadedFileQuietly(req.file);
      return next(
        createHttpError('Access denied: You may only upload slips for your own invoices', 403)
      );
    }

    if (invoice.isPaidLock) {
      await removeUploadedFileQuietly(req.file);
      return next(
        createHttpError('Invoice is already paid and permanently locked', 403)
      );
    }

    invoice.paymentMethod = 'Bank Transfer';
    invoice.paymentStatus = 'Slip Uploaded';
    invoice.paymentSlipUrl = resolveUploadedFileUrl(req.file);
    invoice.transferReference = String(req.body?.transferReference || '').trim();
    invoice.slipUploadedAt = new Date();
    await invoice.save();

    await invoice.populate({
      path: 'appointmentId',
      select: 'appointmentDateTime visitType routeRegion status assignedNurseId',
      populate: {
        path: 'assignedNurseId',
        select: 'name registrationNumber',
      },
    });

    return res.status(200).json({
      success: true,
      message: `Bank transfer slip uploaded for invoice ${invoice.invoiceNumber}. Our administrator will verify and confirm your payment shortly.`,
      data: {
        invoice: invoice.toJSON(),
      },
    });
  } catch (error) {
    await removeUploadedFileQuietly(req.file);
    return next(error);
  }
};

module.exports = {
  getAllInvoices,
  getMyInvoices,
  markInvoicePaid,
  uploadInvoicePaymentSlip,
  computeRevenueMetrics,
};
