const mongoose = require('mongoose');
const WoundAssessment = require('../models/WoundAssessment');
const Appointment = require('../models/Appointment');
const InventoryItem = require('../models/InventoryItem');
const Invoice = require('../models/Invoice');
const BillingSettings = require('../models/BillingSettings');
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
 * Checks whether Mongoose has an active MongoDB connection.
 *
 * @returns {boolean} True when connected.
 */
const isDatabaseConnected = () => mongoose.connection.readyState === 1;

/**
 * Computes percentage healing delta relative to the baseline assessment
 * (positive percentage indicates wound surface area reduction).
 *
 * @param {Array<{ surfaceArea: number, recordedAt?: Date|string }>} assessments - Chronological assessments.
 * @returns {{
 *   assessmentsWithDelta: Array<object>,
 *   metrics: {
 *     totalAssessments: number,
 *     baselineSurfaceArea: number|null,
 *     latestSurfaceArea: number|null,
 *     healingDeltaPercent: number,
 *     baselineDate: Date|string|null,
 *     latestDate: Date|string|null
 *   }
 * }} Enriched assessments and overall healing metrics.
 */
const computeHealingMetrics = (assessments) => {
  if (!assessments || assessments.length === 0) {
    return {
      assessmentsWithDelta: [],
      metrics: {
        totalAssessments: 0,
        baselineSurfaceArea: null,
        latestSurfaceArea: null,
        healingDeltaPercent: 0,
        baselineDate: null,
        latestDate: null,
      },
    };
  }

  const baseline = assessments[0];
  const latest = assessments[assessments.length - 1];
  const baselineArea = Number(baseline.surfaceArea);
  const latestArea = Number(latest.surfaceArea);

  const calcDelta = (area) => {
    if (!baselineArea || baselineArea <= 0) return 0;
    return Number((((baselineArea - Number(area)) / baselineArea) * 100).toFixed(1));
  };

  const assessmentsWithDelta = assessments.map((item) => ({
    ...item,
    healingDeltaFromBaselinePercent: calcDelta(item.surfaceArea),
  }));

  return {
    assessmentsWithDelta,
    metrics: {
      totalAssessments: assessments.length,
      baselineSurfaceArea: baselineArea,
      latestSurfaceArea: latestArea,
      healingDeltaPercent: calcDelta(latestArea),
      baselineDate: baseline.recordedAt || baseline.createdAt || null,
      latestDate: latest.recordedAt || latest.createdAt || null,
    },
  };
};

/**
 * Parses and normalizes optional `consumablesUsed` input from multipart form-data
 * or JSON bodies into an aggregated array of `{ itemId, quantity }`.
 *
 * @param {string|Array<object>|undefined} rawConsumables - Raw input field.
 * @returns {Array<{ itemId: string, quantity: number }>} Aggregated consumable requests.
 * @throws {Error & { statusCode: number }} When payload structure or quantity is invalid.
 */
const parseConsumablesInput = (rawConsumables) => {
  if (rawConsumables === undefined || rawConsumables === null || rawConsumables === '') {
    return [];
  }

  let parsed = rawConsumables;
  if (typeof rawConsumables === 'string') {
    try {
      parsed = JSON.parse(rawConsumables);
    } catch {
      throw createHttpError('Invalid consumablesUsed JSON format', 400);
    }
  }

  if (!Array.isArray(parsed)) {
    throw createHttpError('consumablesUsed must be an array of { itemId, quantity }', 400);
  }

  const aggregated = new Map();
  for (const entry of parsed) {
    if (!entry || !entry.itemId) {
      throw createHttpError('Each consumable item must specify a valid itemId', 400);
    }
    const qty = Number(entry.quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      throw createHttpError(
        'Each consumable item quantity must be a positive integer',
        400
      );
    }
    const key = String(entry.itemId);
    aggregated.set(key, (aggregated.get(key) || 0) + qty);
  }

  return Array.from(aggregated.entries()).map(([itemId, quantity]) => ({
    itemId,
    quantity,
  }));
};

/**
 * Generates a unique human-readable invoice number (e.g., `INV-2026-482190`).
 *
 * @returns {string} Formatted invoice identifier.
 */
const generateInvoiceNumber = () => {
  const year = new Date().getFullYear();
  const suffix = `${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 90)}`;
  return `INV-${year}-${suffix}`;
};

/**
 * Records a new clinical wound assessment with mandatory photographic evidence
 * (SRS REQ-WND-001 & REQ-WND-002), computes surface area, decrements consumed
 * medical inventory items, marks the linked appointment `Completed`, and generates
 * an itemized `Invoice` (preventing duplicate invoices per `appointmentId`).
 *
 * @route   POST /api/wounds
 * @access  Private (Nurse, Admin)
 * @async
 * @function createWoundAssessment
 * @param {import('express').Request} req - Express request object (multipart/form-data).
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const createWoundAssessment = async (req, res, next) => {
  const decrementedItems = [];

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
      appointmentId,
      length,
      width,
      clinicalNotes = '',
      digitalSignature,
      recordedAt,
      routeCharge: rawRouteCharge,
      consumablesUsed: rawConsumables,
    } = req.body;

    if (!appointmentId) {
      await removeUploadedFileQuietly(req.file);
      return next(createHttpError('appointmentId is required', 400));
    }

    const parsedLength = Number(length);
    const parsedWidth = Number(width);

    if (
      !Number.isFinite(parsedLength) ||
      parsedLength < 0.1 ||
      !Number.isFinite(parsedWidth) ||
      parsedWidth < 0.1
    ) {
      await removeUploadedFileQuietly(req.file);
      return next(
        createHttpError(
          'Valid wound length and width in cm (minimum 0.1 cm each) are required',
          400
        )
      );
    }

    if (!digitalSignature || !String(digitalSignature).trim()) {
      await removeUploadedFileQuietly(req.file);
      return next(
        createHttpError('Nurse digital signature confirmation is required', 400)
      );
    }

    const requestedConsumables = parseConsumablesInput(rawConsumables);

    let parsedRouteCharge = 0;
    if (
      rawRouteCharge !== undefined &&
      rawRouteCharge !== null &&
      String(rawRouteCharge).trim() !== ''
    ) {
      parsedRouteCharge = Number(rawRouteCharge);
      if (!Number.isFinite(parsedRouteCharge) || parsedRouteCharge < 0) {
        await removeUploadedFileQuietly(req.file);
        return next(
          createHttpError(
            'Route / travel charge must be a non-negative number (LKR)',
            400
          )
        );
      }
      parsedRouteCharge = Number(parsedRouteCharge.toFixed(2));
    }

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      await removeUploadedFileQuietly(req.file);
      return next(createHttpError('Linked appointment not found', 404));
    }

    if (appointment.status === 'Cancelled') {
      await removeUploadedFileQuietly(req.file);
      return next(
        createHttpError('Cannot record a wound assessment for a cancelled appointment', 400)
      );
    }

    if (
      req.user.role === 'Nurse' &&
      (!appointment.assignedNurseId ||
        appointment.assignedNurseId.toString() !== req.user._id.toString())
    ) {
      await removeUploadedFileQuietly(req.file);
      return next(
        createHttpError(
          'Access denied: You are not the assigned nurse for this appointment',
          403
        )
      );
    }

    let resolvedRecordedAt = new Date();
    if (recordedAt) {
      const candidateDate = new Date(recordedAt);
      if (Number.isNaN(candidateDate.getTime())) {
        await removeUploadedFileQuietly(req.file);
        return next(createHttpError('Invalid recordedAt timestamp', 400));
      }
      resolvedRecordedAt = candidateDate;
    }

    // Validate stock availability before mutating inventory
    const resolvedLineItems = [];
    for (const reqItem of requestedConsumables) {
      const stockDoc = await InventoryItem.findById(reqItem.itemId);
      if (!stockDoc) {
        await removeUploadedFileQuietly(req.file);
        return next(
          createHttpError(`Inventory item '${reqItem.itemId}' not found`, 404)
        );
      }
      if (stockDoc.globalStockCount < reqItem.quantity) {
        await removeUploadedFileQuietly(req.file);
        return next(
          createHttpError(
            `Insufficient stock for ${stockDoc.itemName}. Available: ${stockDoc.globalStockCount}, requested: ${reqItem.quantity}`,
            400
          )
        );
      }

      resolvedLineItems.push({
        itemId: stockDoc._id,
        itemName: stockDoc.itemName,
        quantity: reqItem.quantity,
        unitPrice: stockDoc.unitPrice,
        subtotal: Number((reqItem.quantity * stockDoc.unitPrice).toFixed(2)),
      });
    }

    // Atomically decrement stock and track for rollback on unexpected failure
    for (const line of resolvedLineItems) {
      const updatedStock = await InventoryItem.findOneAndUpdate(
        { _id: line.itemId, globalStockCount: { $gte: line.quantity } },
        { $inc: { globalStockCount: -line.quantity } },
        { new: true }
      );
      if (!updatedStock) {
        throw createHttpError(
          `Insufficient stock for ${line.itemName} during dispatch`,
          400
        );
      }
      decrementedItems.push({ itemId: line.itemId, quantity: line.quantity });
    }

    const woundPhotoUrl = resolveUploadedFileUrl(req.file);
    const resolvedRootCaseId =
      appointment.rootCaseId || appointment.triageTicketId || null;

    const assessment = await WoundAssessment.create({
      appointmentId: appointment._id,
      rootCaseId: resolvedRootCaseId,
      woundLabel: appointment.woundLabel || '',
      patientId: appointment.patientId,
      nurseId: req.user._id,
      length: parsedLength,
      width: parsedWidth,
      woundPhotoUrl,
      clinicalNotes: String(clinicalNotes || '').trim(),
      digitalSignature: String(digitalSignature).trim(),
      recordedAt: resolvedRecordedAt,
    });

    appointment.status = 'Completed';
    await appointment.save();

    // Prevent duplicate invoices for the same appointmentId
    let invoice = await Invoice.findOne({ appointmentId: appointment._id });
    if (!invoice) {
      const billingSettings = await BillingSettings.getGlobalSettings();
      const baseServiceCharge = Number(billingSettings.baseServiceCharge ?? 1500);
      const consumablesTotal = Number(
        resolvedLineItems
          .reduce((sum, item) => sum + item.subtotal, 0)
          .toFixed(2)
      );
      const clinicServiceFee = Number(
        (baseServiceCharge + consumablesTotal).toFixed(2)
      );
      const totalAmount = Number(
        (clinicServiceFee + parsedRouteCharge).toFixed(2)
      );

      invoice = await Invoice.create({
        invoiceNumber: generateInvoiceNumber(),
        appointmentId: appointment._id,
        patientId: appointment.patientId,
        baseServiceCharge,
        consumablesTotal,
        clinicServiceFee,
        nurseRouteCharge: parsedRouteCharge,
        consumablesUsed: resolvedLineItems,
        totalAmount,
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Wound assessment recorded, inventory synced, and invoice generated',
      data: {
        assessment: assessment.toJSON(),
        appointment: appointment.toJSON(),
        invoice: invoice.toJSON(),
      },
    });
  } catch (error) {
    // Roll back any decremented stock if persistence failed
    for (const rollback of decrementedItems) {
      await InventoryItem.updateOne(
        { _id: rollback.itemId },
        { $inc: { globalStockCount: rollback.quantity } }
      ).catch(() => {});
    }
    await removeUploadedFileQuietly(req.file);
    return next(error);
  }
};

/**
 * Retrieves chronological wound assessments for a patient along with computed
 * percentage healing delta from the initial baseline assessment (SRS REQ-WND-003).
 *
 * @route   GET /api/wounds/patient/:patientId
 * @access  Private (Authenticated users; Patients restricted to own ID)
 * @async
 * @function getPatientWoundHistory
 * @param {import('express').Request} req - Express request object containing `:patientId`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getPatientWoundHistory = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const { patientId } = req.params;
    const { rootCaseId } = req.query;

    if (!mongoose.isValidObjectId(patientId)) {
      return next(createHttpError('Invalid patient identifier', 400));
    }

    if (req.user.role === 'Patient' && req.user._id.toString() !== patientId) {
      return next(
        createHttpError(
          'Access denied: Patients may only access their own wound healing history',
          403
        )
      );
    }

    if (req.user.role === 'Nurse') {
      const [hasAssignedAppt, hasRecordedAssessment] = await Promise.all([
        Appointment.exists({ patientId, assignedNurseId: req.user._id }),
        WoundAssessment.exists({ patientId, nurseId: req.user._id }),
      ]);
      if (!hasAssignedAppt && !hasRecordedAssessment) {
        return next(
          createHttpError(
            'Access denied: Nurses may only view wound history for assigned patients',
            403
          )
        );
      }
    }

    const filter = { patientId };
    if (rootCaseId && String(rootCaseId).trim()) {
      if (!mongoose.isValidObjectId(String(rootCaseId).trim())) {
        return next(createHttpError('Invalid rootCaseId filter parameter', 400));
      }
      filter.rootCaseId = String(rootCaseId).trim();
    }

    const docs = await WoundAssessment.find(filter)
      .sort({ recordedAt: 1, createdAt: 1 })
      .populate('nurseId', 'name registrationNumber currentRegion')
      .populate('appointmentId', 'appointmentDateTime visitType status rootCaseId woundLabel');

    const serialized = docs.map((doc) => doc.toJSON());
    const { assessmentsWithDelta, metrics } = computeHealingMetrics(serialized);

    return res.status(200).json({
      success: true,
      count: assessmentsWithDelta.length,
      data: {
        assessments: assessmentsWithDelta,
        metrics,
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createWoundAssessment,
  getPatientWoundHistory,
  computeHealingMetrics,
};
