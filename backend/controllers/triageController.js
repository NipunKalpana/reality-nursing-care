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
 * Extracts an optional authenticated user ID from a Bearer Authorization header
 * without blocking anonymous callers when absent or invalid.
 *
 * @param {import('express').Request} req - Express request object.
 * @returns {string|null} Verified user ID or null.
 */
const extractOptionalUserId = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ') || !process.env.JWT_SECRET) {
    return null;
  }
  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return decoded?.id || null;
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

    if (parentCaseId && String(parentCaseId).trim()) {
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
    const authenticatedUserId = extractOptionalUserId(req);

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

    if (authenticatedUserId && mongoose.isValidObjectId(authenticatedUserId)) {
      ticketPayload.convertedPatientId = authenticatedUserId;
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
 * Public lookup endpoint allowing patients to check the status of a triage
 * request by either Triage Ticket ID or 10-digit Mobile Number.
 *
 * @route   GET /api/triage/status
 * @access  Public
 * @async
 * @function checkTriageStatus
 * @param {import('express').Request} req - Express request object with `req.query.query`.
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

    const rawQuery = String(req.query.query || '').trim();
    if (!rawQuery) {
      return next(
        createHttpError(
          'Please enter a Triage Ticket ID or 10-digit Mobile Number',
          400
        )
      );
    }

    const sanitizePublicInvoice = (inv) =>
      inv
        ? {
            _id: inv._id,
            invoiceNumber: inv.invoiceNumber,
            baseServiceCharge: inv.baseServiceCharge,
            consumablesTotal: inv.consumablesTotal,
            clinicServiceFee: inv.clinicServiceFee,
            nurseRouteCharge: inv.nurseRouteCharge,
            totalAmount: inv.totalAmount,
            paymentMethod: inv.paymentMethod || 'Cash',
            paymentStatus: inv.isPaidLock ? 'Paid' : inv.paymentStatus || 'Unpaid',
            paymentSlipUrl: inv.paymentSlipUrl || null,
            transferReference: inv.transferReference || '',
            slipUploadedAt: inv.slipUploadedAt || null,
            isPaidLock: Boolean(inv.isPaidLock),
            paidAt: inv.paidAt || null,
            createdAt: inv.createdAt,
          }
        : null;

    const enrichPublicTickets = async (ticketDocs) => {
      const ticketIds = ticketDocs.map((t) => t._id);
      const appointments = await Appointment.find({
        triageTicketId: { $in: ticketIds },
      })
        .sort({ createdAt: -1 })
        .select('_id triageTicketId status visitType appointmentDateTime');

      const apptIds = appointments.map((a) => a._id);
      const invoices =
        apptIds.length > 0
          ? await Invoice.find({ appointmentId: { $in: apptIds } }).sort({
              createdAt: -1,
            })
          : [];

      const invoiceByApptId = new Map();
      for (const inv of invoices) {
        invoiceByApptId.set(inv.appointmentId.toString(), inv);
      }

      const apptByTicketId = new Map();
      for (const appt of appointments) {
        const key = appt.triageTicketId.toString();
        if (!apptByTicketId.has(key)) {
          apptByTicketId.set(key, appt);
        }
      }

      return ticketDocs.map((doc) => {
        const linkedAppt = apptByTicketId.get(doc._id.toString()) || null;
        const linkedInvoice = linkedAppt
          ? invoiceByApptId.get(linkedAppt._id.toString()) || null
          : null;

        return {
          _id: doc._id,
          patientName: doc.patientName,
          woundLabel: doc.woundLabel || 'Primary Wound Case',
          isFollowUp: Boolean(doc.isFollowUp),
          description: doc.description,
          status: doc.status,
          isOverdue: Boolean(doc.isOverdue),
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
          appointment: linkedAppt
            ? {
                _id: linkedAppt._id,
                status: linkedAppt.status,
                visitType: linkedAppt.visitType,
                appointmentDateTime: linkedAppt.appointmentDateTime,
              }
            : null,
          invoice: sanitizePublicInvoice(linkedInvoice),
        };
      });
    };

    if (mongoose.isValidObjectId(rawQuery)) {
      const ticket = await TriageTicket.findById(rawQuery);
      if (!ticket) {
        return next(
          createHttpError('No triage ticket found for the provided Ticket ID', 404)
        );
      }

      const enriched = await enrichPublicTickets([ticket]);

      return res.status(200).json({
        success: true,
        data: {
          searchType: 'ticketId',
          matchedMobile: null,
          ticket: enriched[0],
          tickets: enriched,
        },
      });
    }

    if (SRI_LANKAN_PHONE_REGEX.test(rawQuery)) {
      const tickets = await TriageTicket.find({ mobileNumber: rawQuery }).sort({
        createdAt: -1,
      });

      if (tickets.length === 0) {
        return next(
          createHttpError(
            'No triage tickets found for the provided mobile number',
            404
          )
        );
      }

      const sanitized = await enrichPublicTickets(tickets);

      return res.status(200).json({
        success: true,
        data: {
          searchType: 'mobileNumber',
          matchedMobile: rawQuery,
          ticket: sanitized[0],
          tickets: sanitized,
        },
      });
    }

    return next(
      createHttpError(
        'Enter a valid Triage Ticket ID or 10-digit Sri Lankan mobile number starting with 0',
        400
      )
    );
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
      matchConditions.push({ mobileNumber: req.user.mobileNumber });
    } else if (req.user.email) {
      const emailPhoneMatch = req.user.email.match(
        /^(0\d{9})@patient\.realitycare\.lk$/
      );
      if (emailPhoneMatch) {
        matchConditions.push({ mobileNumber: emailPhoneMatch[1] });
      }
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
 * Approves a Pending triage ticket, automatically provisions a `Patient` account
 * in the `User` collection if one does not already exist for the generated email
 * (`<mobileNumber>@patient.realitycare.lk`), links `convertedPatientId`, and returns
 * both the updated ticket and the patient profile.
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

    const generatedEmail = `${ticket.mobileNumber}@patient.realitycare.lk`.toLowerCase();
    let patientUser = null;
    if (ticket.convertedPatientId) {
      patientUser = await User.findById(ticket.convertedPatientId);
    }
    if (!patientUser) {
      patientUser = await User.findOne({
        $or: [{ mobileNumber: ticket.mobileNumber }, { email: generatedEmail }],
      });
    }
    let accountCreated = false;

    if (!patientUser) {
      patientUser = await User.create({
        name: ticket.patientName,
        email: generatedEmail,
        password: 'Password@123',
        role: 'Patient',
        mobileNumber: ticket.mobileNumber,
        homeAddress: ticket.homeAddress,
        currentRegion: '',
        isActive: true,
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
