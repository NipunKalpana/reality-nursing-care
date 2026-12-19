const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const TriageTicket = require('../models/TriageTicket');
const { SRI_LANKAN_PHONE_REGEX } = require('../models/TriageTicket');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const Invoice = require('../models/Invoice');
const {
  resolveUploadedFileUrl,
  removeUploadedFileQuietly,
} = require('../middleware/uploadMiddleware');

/**
 * Computes the default initial appointment slot (tomorrow at 09:00 AM local server time)
 * when onboarding an approved triage ticket into the booking queue.
 *
 * @returns {Date} Date instance set to tomorrow at 09:00:00.000.
 */
const getTomorrowMorningSlot = () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  return tomorrow;
};

/**
 * Constructs an Error with an explicit HTTP status code for centralized handling.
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
 * Checks whether Mongoose has an active database connection.
 *
 * @returns {boolean} True if connected.
 */
const isDatabaseConnected = () => mongoose.connection.readyState === 1;

/**
 * Extracts and verifies an optional authenticated active user from a Bearer
 * Authorization header without blocking anonymous callers when absent or invalid.
 *
 * @async
 * @param {import('express').Request} req - Express request object.
 * @returns {Promise<{ _id: object, role: string, mobileNumber?: string }|null>} Verified active user or null.
 */
const extractOptionalUser = async (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ') || !process.env.JWT_SECRET) {
    return null;
  }
  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    });
    if (!decoded?.id || !mongoose.isValidObjectId(decoded.id)) {
      return null;
    }
    const user = await User.findById(decoded.id).select('_id role isActive mobileNumber');
    if (!user || !user.isActive) {
      return null;
    }
    return user;
  } catch {
    return null;
  }
};

/**
 * Submits a new public or authenticated patient triage request.
 * Wound photograph attachment is optional so patients without a camera or in
 * urgent situations can submit using clinical symptoms alone.
 *
 * @route   POST /api/triage
 * @access  Public (links patient automatically when authenticated)
 * @async
 * @function submitTriageRequest
 * @param {import('express').Request} req - Express request object (multipart/form-data or JSON).
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const submitTriageRequest = async (req, res, next) => {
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

    const {
      patientName,
      mobileNumber,
      homeAddress,
      description,
      parentCaseId = null,
      woundLabel = '',
    } = req.body;

    let resolvedParentCaseId = null;
    let resolvedIsFollowUp = false;
    let resolvedWoundLabel = String(woundLabel || '').trim() || 'Primary Wound Case';
    let resolvedName = String(patientName || '').trim();
    let resolvedMobile = String(mobileNumber || '').trim();
    let resolvedAddress = String(homeAddress || '').trim();

    const authenticatedUser = await extractOptionalUser(req);

    if (parentCaseId && String(parentCaseId).trim()) {
      if (!authenticatedUser) {
        await removeUploadedFileQuietly(req.file);
        return next(
          createHttpError('Authentication is required to submit a follow-up triage request', 401)
        );
      }

      const candidateParentId = String(parentCaseId).trim();
      if (!mongoose.isValidObjectId(candidateParentId)) {
        await removeUploadedFileQuietly(req.file);
        return next(createHttpError('Invalid parentCaseId reference', 400));
      }

      const parentTicket = await TriageTicket.findById(candidateParentId);
      if (!parentTicket) {
        await removeUploadedFileQuietly(req.file);
        return next(createHttpError('Parent wound case not found', 404));
      }

      if (authenticatedUser.role === 'Patient') {
        const ownsById =
          parentTicket.convertedPatientId &&
          parentTicket.convertedPatientId.toString() === authenticatedUser._id.toString();
        const ownsUnclaimedByMobile =
          !parentTicket.convertedPatientId &&
          authenticatedUser.mobileNumber &&
          parentTicket.mobileNumber === authenticatedUser.mobileNumber;

        if (!ownsById && !ownsUnclaimedByMobile) {
          await removeUploadedFileQuietly(req.file);
          return next(
            createHttpError(
              'Access denied: You may only submit follow-up requests for your own wound cases',
              403
            )
          );
        }
      } else if (authenticatedUser.role !== 'Admin') {
        await removeUploadedFileQuietly(req.file);
        return next(
          createHttpError('Access denied: Unauthorized role for follow-up submission', 403)
        );
      }

      resolvedParentCaseId = parentTicket.parentCaseId || parentTicket._id;
      resolvedIsFollowUp = true;
      resolvedWoundLabel = parentTicket.woundLabel || resolvedWoundLabel;
      resolvedName = resolvedName || parentTicket.patientName;
      resolvedMobile = resolvedMobile || parentTicket.mobileNumber;
      resolvedAddress = resolvedAddress || parentTicket.homeAddress;
    }

    if (!resolvedName || !resolvedMobile || !resolvedAddress || !description) {
      await removeUploadedFileQuietly(req.file);
      return next(
        createHttpError(
          'Patient name, mobile number, home address, and condition description are required',
          400
        )
      );
    }

    const initialWoundPhotoUrl = resolveUploadedFileUrl(req.file);

    const ticketPayload = {
      patientName: resolvedName,
      mobileNumber: resolvedMobile,
      homeAddress: resolvedAddress,
      description: String(description).trim(),
      initialWoundPhotoUrl,
      status: 'Pending',
      parentCaseId: resolvedParentCaseId,
      woundLabel: resolvedWoundLabel,
      isFollowUp: resolvedIsFollowUp,
    };

    if (authenticatedUser && authenticatedUser.role === 'Patient') {
      ticketPayload.convertedPatientId = authenticatedUser._id;
    }

    const ticket = await TriageTicket.create(ticketPayload);

    return res.status(201).json({
      success: true,
      message: 'Triage request submitted successfully',
      data: {
        ticket: ticket.toJSON(),
      },
    });
  } catch (error) {
    await removeUploadedFileQuietly(req.file);
    return next(error);
  }
};

/**
 * Public lookup endpoint allowing patients to check non-sensitive triage status
 * only when BOTH a valid Triage Ticket ID and its registered 10-digit Mobile
 * Number are provided together (prevents mobile enumeration and PII exposure).
 *
 * @route   GET /api/triage/status
 * @access  Public
 * @async
 * @function checkTriageStatus
 * @param {import('express').Request} req - Express request object with `ticketId` and `mobileNumber`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const checkTriageStatus = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const cleanTicketId = String(req.query.ticketId || '').trim();
    const cleanMobile = String(req.query.mobileNumber || '').trim();

    if (!cleanTicketId || !cleanMobile) {
      return next(
        createHttpError(
          'Both Triage Ticket ID and registered 10-digit Mobile Number are required to check status.',
          400
        )
      );
    }

    if (!mongoose.isValidObjectId(cleanTicketId)) {
      return next(createHttpError('Please enter a valid Triage Ticket ID.', 400));
    }

    if (!SRI_LANKAN_PHONE_REGEX.test(cleanMobile)) {
      return next(
        createHttpError(
          'Please enter a valid 10-digit Sri Lankan mobile number starting with 0.',
          400
        )
      );
    }

    const ticket = await TriageTicket.findOne({
      _id: cleanTicketId,
      mobileNumber: cleanMobile,
    }).select('_id status woundLabel isFollowUp createdAt updatedAt');

    if (!ticket) {
      return next(
        createHttpError(
          'No triage ticket found matching that Ticket ID and mobile number.',
          404
        )
      );
    }

    const linkedAppt = await Appointment.findOne({ triageTicketId: ticket._id })
      .sort({ createdAt: -1 })
      .select('_id status visitType appointmentDateTime');

    const linkedInvoice = linkedAppt
      ? await Invoice.findOne({ appointmentId: linkedAppt._id })
          .sort({ createdAt: -1 })
          .select(
            '_id invoiceNumber totalAmount paymentStatus isPaidLock paidAt slipUploadedAt'
          )
      : null;

    const sanitizedTicket = {
      _id: ticket._id,
      woundLabel: ticket.woundLabel || 'Primary Wound Case',
      isFollowUp: Boolean(ticket.isFollowUp),
      status: ticket.status,
      isOverdue: Boolean(ticket.isOverdue),
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
      appointment: linkedAppt
        ? {
            status: linkedAppt.status,
            visitType: linkedAppt.visitType,
            appointmentDateTime: linkedAppt.appointmentDateTime,
          }
        : null,
      invoice: linkedInvoice
        ? {
            _id: linkedInvoice._id,
            invoiceNumber: linkedInvoice.invoiceNumber,
            totalAmount: linkedInvoice.totalAmount,
            paymentStatus: linkedInvoice.isPaidLock
              ? 'Paid'
              : linkedInvoice.paymentStatus || 'Unpaid',
            slipUploadedAt: linkedInvoice.slipUploadedAt || null,
            isPaidLock: Boolean(linkedInvoice.isPaidLock),
            paidAt: linkedInvoice.paidAt || null,
          }
        : null,
    };

    return res.status(200).json({
      success: true,
      data: {
        ticket: sanitizedTicket,
        tickets: [sanitizedTicket],
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Retrieves all triage requests belonging to the currently authenticated patient,
 * matched by `convertedPatientId` or their registered `mobileNumber`.
 *
 * @route   GET /api/triage/my
 * @access  Private (Patient)
 * @async
 * @function getMyTriageTickets
 * @param {import('express').Request} req - Express request object containing `req.user`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getMyTriageTickets = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const matchConditions = [{ convertedPatientId: req.user._id }];

    if (req.user.mobileNumber && SRI_LANKAN_PHONE_REGEX.test(req.user.mobileNumber)) {
      matchConditions.push({
        convertedPatientId: null,
        mobileNumber: req.user.mobileNumber,
      });
    }

    const docs = await TriageTicket.find({ $or: matchConditions })
      .sort({ createdAt: -1 })
      .populate('parentCaseId', '_id woundLabel status createdAt');

    const tickets = docs.map((doc) => ({
      ...doc.toJSON(),
      isOverdue: Boolean(doc.isOverdue),
    }));

    return res.status(200).json({
      success: true,
      count: tickets.length,
      data: {
        tickets,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Retrieves all triage tickets sorted newest-first, including the computed
 * `isOverdue` SLA flag (`status === 'Pending'` and older than 15 minutes per SRS REQ-TRG-003).
 *
 * @route   GET /api/triage
 * @access  Private (Admin only)
 * @async
 * @function getAllTriageTickets
 * @param {import('express').Request} _req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getAllTriageTickets = async (_req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const ticketDocs = await TriageTicket.find()
      .sort({ createdAt: -1 })
      .populate('convertedPatientId', 'name email currentRegion role isActive')
      .populate('parentCaseId', '_id woundLabel status createdAt');

    const tickets = ticketDocs.map((doc) => {
      const serialized = doc.toJSON();
      return {
        ...serialized,
        isOverdue: Boolean(doc.isOverdue),
      };
    });

    return res.status(200).json({
      success: true,
      count: tickets.length,
      data: {
        tickets,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Approves a Pending triage ticket, links or provisions a `Patient` account
 * with a cryptographically random temporary password (`mustResetPassword = true`),
 * links `convertedPatientId`, and queues an Unassigned appointment.
 *
 * @route   PATCH /api/triage/:id/approve
 * @access  Private (Admin only)
 * @async
 * @function approveTriageTicket
 * @param {import('express').Request} req - Express request object containing `:id`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const approveTriageTicket = async (req, res, next) => {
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
      return next(createHttpError('Invalid triage ticket identifier', 400));
    }

    const ticket = await TriageTicket.findById(req.params.id);
    if (!ticket) {
      return next(createHttpError('Triage ticket not found', 404));
    }

    if (ticket.status !== 'Pending') {
      return next(
        createHttpError(
          `Triage ticket cannot be approved because its status is already '${ticket.status}'`,
          400
        )
      );
    }

    let patientUser = null;
    if (ticket.convertedPatientId) {
      patientUser = await User.findById(ticket.convertedPatientId);
    }
    if (!patientUser) {
      patientUser = await User.findOne({
        mobileNumber: ticket.mobileNumber,
        role: 'Patient',
      });
    }
    let accountCreated = false;

    if (!patientUser) {
      const randomToken = crypto.randomBytes(8).toString('hex');
      const temporaryPassword = crypto.randomBytes(24).toString('base64url');
      patientUser = await User.create({
        name: ticket.patientName,
        email: `patient-${randomToken}@pending.realitycare.local`,
        password: temporaryPassword,
        role: 'Patient',
        mobileNumber: ticket.mobileNumber,
        homeAddress: ticket.homeAddress,
        currentRegion: '',
        isActive: true,
        mustResetPassword: true,
      });
      accountCreated = true;
    }

    ticket.status = 'Approved';
    ticket.convertedPatientId = patientUser._id;
    await ticket.save();

    const rootCaseId = ticket.parentCaseId || ticket._id;
    const resolvedWoundLabel = ticket.woundLabel || 'Primary Wound Case';

    // For nested follow-ups, identify the previously assigned nurse on this wound case
    let suggestedNurse = null;
    if (ticket.parentCaseId) {
      const previousAssignedAppt = await Appointment.findOne({
        $or: [{ rootCaseId }, { triageTicketId: rootCaseId }],
        assignedNurseId: { $ne: null },
        status: { $ne: 'Cancelled' },
      })
        .sort({ createdAt: -1 })
        .populate('assignedNurseId', 'name email registrationNumber currentRegion isActive');

      if (
        previousAssignedAppt?.assignedNurseId &&
        previousAssignedAppt.assignedNurseId.isActive
      ) {
        suggestedNurse = previousAssignedAppt.assignedNurseId;
      }
    }

    // Automatically enqueue an Unassigned Home Visit appointment linked to rootCaseId
    const appointment = await Appointment.create({
      patientId: patientUser._id,
      triageTicketId: ticket._id,
      rootCaseId,
      woundLabel: resolvedWoundLabel,
      assignedNurseId: null,
      suggestedNurseId: suggestedNurse ? suggestedNurse._id : null,
      appointmentDateTime: getTomorrowMorningSlot(),
      visitType: 'Home Visit',
      status: 'Unassigned',
      routeRegion: patientUser.currentRegion || '',
      notes: ticket.description,
    });

    await ticket.populate('convertedPatientId', 'name email currentRegion role isActive');
    await ticket.populate('parentCaseId', '_id woundLabel status createdAt');

    const serializedTicket = ticket.toJSON();
    serializedTicket.isOverdue = false;

    return res.status(200).json({
      success: true,
      message: accountCreated
        ? 'Triage ticket approved, Patient account provisioned, and Unassigned appointment queued'
        : 'Triage ticket approved, linked to existing Patient account, and Unassigned appointment queued',
      data: {
        ticket: serializedTicket,
        patient: patientUser.toJSON(),
        appointment: appointment.toJSON(),
        suggestedNurse: suggestedNurse ? suggestedNurse.toJSON() : null,
        accountCreated,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Rejects a Pending triage ticket.
 *
 * @route   PATCH /api/triage/:id/reject
 * @access  Private (Admin only)
 * @async
 * @function rejectTriageTicket
 * @param {import('express').Request} req - Express request object containing `:id`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const rejectTriageTicket = async (req, res, next) => {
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
      return next(createHttpError('Invalid triage ticket identifier', 400));
    }

    const ticket = await TriageTicket.findById(req.params.id);
    if (!ticket) {
      return next(createHttpError('Triage ticket not found', 404));
    }

    if (ticket.status !== 'Pending') {
      return next(
        createHttpError(
          `Triage ticket cannot be rejected because its status is already '${ticket.status}'`,
          400
        )
      );
    }

    ticket.status = 'Rejected';
    await ticket.save();

    const serializedTicket = ticket.toJSON();
    serializedTicket.isOverdue = false;

    return res.status(200).json({
      success: true,
      message: 'Triage ticket rejected',
      data: {
        ticket: serializedTicket,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Public endpoint allowing an unauthenticated triage patient to upload a bank
 * transfer payment slip matched securely by `ticketId` and `mobileNumber`.
 *
 * @route   POST /api/triage/public-payment-slip
 * @access  Public
 * @async
 * @function submitPublicPaymentSlip
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const submitPublicPaymentSlip = async (req, res, next) => {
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

    if (!req.file) {
      return next(
        createHttpError(
          'Bank transfer slip file (.pdf, .jpg, .jpeg, or .png) is required',
          400
        )
      );
    }

    const { ticketId, mobileNumber, invoiceId, transferReference = '' } = req.body || {};
    const cleanTicketId = String(ticketId || '').trim();
    const cleanMobile = String(mobileNumber || '').trim();

    if (!mongoose.isValidObjectId(cleanTicketId)) {
      await removeUploadedFileQuietly(req.file);
      return next(createHttpError('Valid Triage Ticket ID is required', 400));
    }

    if (!SRI_LANKAN_PHONE_REGEX.test(cleanMobile)) {
      await removeUploadedFileQuietly(req.file);
      return next(
        createHttpError(
          'Enter the 10-digit Sri Lankan mobile number registered on this ticket',
          400
        )
      );
    }

    const ticket = await TriageTicket.findOne({
      _id: cleanTicketId,
      mobileNumber: cleanMobile,
    });

    if (!ticket) {
      await removeUploadedFileQuietly(req.file);
      return next(
        createHttpError(
          'No matching triage ticket found for that Ticket ID and mobile number combination',
          404
        )
      );
    }

    const appointments = await Appointment.find({ triageTicketId: ticket._id }).select('_id');
    const apptIds = appointments.map((a) => a._id);
    if (apptIds.length === 0) {
      await removeUploadedFileQuietly(req.file);
      return next(
        createHttpError(
          'No clinical appointment or invoice has been generated for this ticket yet',
          404
        )
      );
    }

    const invoiceQuery = { appointmentId: { $in: apptIds } };
    if (invoiceId && mongoose.isValidObjectId(String(invoiceId).trim())) {
      invoiceQuery._id = String(invoiceId).trim();
    }

    const invoice = await Invoice.findOne(invoiceQuery).sort({ createdAt: -1 });
    if (!invoice) {
      await removeUploadedFileQuietly(req.file);
      return next(
        createHttpError(
          'No generated invoice found for this triage ticket yet',
          404
        )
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
    invoice.transferReference = String(transferReference || '').trim();
    invoice.slipUploadedAt = new Date();
    await invoice.save();

    return res.status(200).json({
      success: true,
      message: `Payment slip uploaded for invoice ${invoice.invoiceNumber}. Status: Payment Slip Under Review.`,
      data: {
        invoice: {
          _id: invoice._id,
          invoiceNumber: invoice.invoiceNumber,
          totalAmount: invoice.totalAmount,
          paymentMethod: invoice.paymentMethod,
          paymentStatus: invoice.paymentStatus,
          paymentSlipUrl: invoice.paymentSlipUrl,
          transferReference: invoice.transferReference,
          slipUploadedAt: invoice.slipUploadedAt,
          isPaidLock: Boolean(invoice.isPaidLock),
          paidAt: invoice.paidAt,
        },
      },
    });
  } catch (error) {
    await removeUploadedFileQuietly(req.file);
    return next(error);
  }
};

module.exports = {
  submitTriageRequest,
  checkTriageStatus,
  submitPublicPaymentSlip,
  getMyTriageTickets,
  getAllTriageTickets,
  approveTriageTicket,
  rejectTriageTicket,
};
