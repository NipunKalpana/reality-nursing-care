const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const { VISIT_TYPES } = require('../models/Appointment');
const User = require('../models/User');

const ONE_HOUR_MS = 60 * 60 * 1000;
const UPDATABLE_STATUSES = ['Scheduled', 'Active', 'Cancelled', 'Completed'];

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
 * Verifies whether Mongoose currently holds an active MongoDB connection.
 *
 * @returns {boolean} True when connected.
 */
const isDatabaseConnected = () => mongoose.connection.readyState === 1;

/**
 * Applies standard clinical population fields to an Appointment Mongoose query.
 *
 * @param {import('mongoose').Query} query - Mongoose Appointment query.
 * @returns {import('mongoose').Query} Populated query.
 */
const populateAppointment = (query) =>
  query
    .populate('patientId', 'name email currentRegion role')
    .populate(
      'triageTicketId',
      'mobileNumber homeAddress description woundLabel isFollowUp parentCaseId initialWoundPhotoUrl createdAt'
    )
    .populate(
      'rootCaseId',
      '_id woundLabel description initialWoundPhotoUrl createdAt status isFollowUp'
    )
    .populate('assignedNurseId', 'name email registrationNumber currentRegion')
    .populate('suggestedNurseId', 'name email registrationNumber currentRegion');

/**
 * Computes the +/- 60-minute double-booking window around a target appointment date.
 *
 * @param {Date} targetDate - Candidate appointment Date object.
 * @returns {{ windowStart: Date, windowEnd: Date }} Inclusive 1-hour conflict boundaries.
 */
const getConflictWindow = (targetDate) => ({
  windowStart: new Date(targetDate.getTime() - ONE_HOUR_MS),
  windowEnd: new Date(targetDate.getTime() + ONE_HOUR_MS),
});

/**
 * Checks whether a nurse already holds a non-cancelled, non-completed appointment
 * within +/- 60 minutes of the requested appointment timestamp (SRS REQ-BKG-001).
 *
 * @async
 * @param {object} params - Conflict check parameters.
 * @param {import('mongoose').Types.ObjectId|string} params.nurseId - Target nurse user ID.
 * @param {Date} params.targetDate - Candidate appointment Date.
 * @param {import('mongoose').Types.ObjectId|string|null} [params.excludeAppointmentId=null] - Current appointment ID to exclude.
 * @returns {Promise<import('mongoose').Document|null>} Conflicting appointment document or null.
 */
const findNurseSchedulingConflict = async ({
  nurseId,
  targetDate,
  excludeAppointmentId = null,
}) => {
  const { windowStart, windowEnd } = getConflictWindow(targetDate);

  const filter = {
    assignedNurseId: nurseId,
    status: { $nin: ['Cancelled', 'Completed'] },
    appointmentDateTime: {
      $gte: windowStart,
      $lte: windowEnd,
    },
  };

  if (excludeAppointmentId) {
    filter._id = { $ne: excludeAppointmentId };
  }

  return Appointment.findOne(filter);
};

/**
 * Retrieves appointments based on caller role.
 * Admins receive all appointments populated with patient, triage contact/address,
 * and nurse metadata; Nurses receive appointments assigned to themselves;
 * Patients receive only their own scheduled/historical appointments.
 *
 * @route   GET /api/appointments
 * @access  Private (Admin, Nurse, Patient)
 * @async
 * @function getAllAppointments
 * @param {import('express').Request} req - Express request object containing `req.user`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getAllAppointments = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    let filter = {};
    if (req.user.role === 'Nurse') {
      filter = {
        assignedNurseId: req.user._id,
        status: { $ne: 'Unassigned' },
      };
    } else if (req.user.role === 'Patient') {
      filter = { patientId: req.user._id };
    }

    const appointments = await populateAppointment(
      Appointment.find(filter).sort({ appointmentDateTime: 1, createdAt: -1 })
    );

    return res.status(200).json({
      success: true,
      count: appointments.length,
      data: {
        appointments: appointments.map((doc) => doc.toJSON()),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Retrieves all active registered nurses along with their current active/scheduled
 * appointment workload counts.
 *
 * @route   GET /api/appointments/nurses
 * @access  Private (Admin only)
 * @async
 * @function getActiveNurses
 * @param {import('express').Request} _req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getActiveNurses = async (_req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const [nurseDocs, workloadStats] = await Promise.all([
      User.find({ role: 'Nurse', isActive: true })
        .select('name email registrationNumber currentRegion isActive')
        .sort({ name: 1 }),
      Appointment.aggregate([
        {
          $match: {
            assignedNurseId: { $ne: null },
            status: { $in: ['Scheduled', 'Active'] },
          },
        },
        {
          $group: {
            _id: '$assignedNurseId',
            assignedCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    const workloadMap = new Map(
      workloadStats.map((entry) => [entry._id.toString(), entry.assignedCount])
    );

    const nurses = nurseDocs.map((nurse) => {
      const serialized = nurse.toJSON();
      return {
        ...serialized,
        assignedCount: workloadMap.get(nurse._id.toString()) || 0,
      };
    });

    return res.status(200).json({
      success: true,
      count: nurses.length,
      data: {
        nurses,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Retrieves active patient accounts for direct appointment scheduling by Administrators.
 *
 * @route   GET /api/appointments/patients
 * @access  Private (Admin only)
 * @async
 * @function getActivePatients
 * @param {import('express').Request} _req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getActivePatients = async (_req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const patients = await User.find({ role: 'Patient', isActive: true })
      .select('name email currentRegion isActive')
      .sort({ name: 1 });

    return res.status(200).json({
      success: true,
      count: patients.length,
      data: {
        patients: patients.map((doc) => doc.toJSON()),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Creates a direct walk-in or home-visit appointment for an existing active patient.
 * If an optional nurse is assigned at creation, enforces +/- 60-minute double-booking prevention.
 *
 * @route   POST /api/appointments
 * @access  Private (Admin only)
 * @async
 * @function createAppointment
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const createAppointment = async (req, res, next) => {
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
      patientId,
      assignedNurseId = null,
      appointmentDateTime,
      visitType = 'Home Visit',
      routeRegion = '',
      notes = '',
    } = req.body;

    if (!patientId || !appointmentDateTime) {
      return next(
        createHttpError('Patient ID and appointment date/time are required', 400)
      );
    }

    if (!VISIT_TYPES.includes(visitType)) {
      return next(
        createHttpError('Visit type must be either Home Visit or In-Center', 400)
      );
    }

    const parsedDate = new Date(appointmentDateTime);
    if (Number.isNaN(parsedDate.getTime())) {
      return next(createHttpError('Invalid appointment date/time format', 400));
    }

    const patient = await User.findById(patientId);
    if (!patient || patient.role !== 'Patient' || !patient.isActive) {
      return next(createHttpError('Active patient account not found', 404));
    }

    let resolvedStatus = 'Unassigned';
    let resolvedNurseId = null;

    if (assignedNurseId) {
      const nurse = await User.findById(assignedNurseId);
      if (!nurse || nurse.role !== 'Nurse' || !nurse.isActive) {
        return next(createHttpError('Selected nurse must be an active Nurse account', 400));
      }

      const conflict = await findNurseSchedulingConflict({
        nurseId: nurse._id,
        targetDate: parsedDate,
      });

      if (conflict) {
        return next(
          createHttpError(
            'Scheduling Conflict: Nurse is already assigned to another patient within this 1-hour slot.',
            409
          )
        );
      }

      resolvedNurseId = nurse._id;
      resolvedStatus = 'Scheduled';
    }

    const created = await Appointment.create({
      patientId: patient._id,
      assignedNurseId: resolvedNurseId,
      appointmentDateTime: parsedDate,
      visitType,
      status: resolvedStatus,
      routeRegion: String(routeRegion || patient.currentRegion || '').trim(),
      notes: String(notes || '').trim(),
    });

    const populated = await populateAppointment(Appointment.findById(created._id));

    return res.status(201).json({
      success: true,
      message: 'Appointment created successfully',
      data: {
        appointment: populated.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Assigns an active Nurse to an appointment for a specified date/time slot.
 * Enforces strict +/- 60-minute double-booking prevention (SRS REQ-BKG-001 & Section 5.2),
 * returning 409 Conflict if the nurse has an overlapping active or scheduled visit.
 *
 * @route   PATCH /api/appointments/:id/assign
 * @access  Private (Admin only)
 * @async
 * @function assignNurseToAppointment
 * @param {import('express').Request} req - Express request object containing `:id`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const assignNurseToAppointment = async (req, res, next) => {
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
      return next(createHttpError('Invalid appointment identifier', 400));
    }

    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return next(createHttpError('Appointment not found', 404));
    }

    if (['Cancelled', 'Completed'].includes(appointment.status)) {
      return next(
        createHttpError(
          `Cannot assign a nurse to a ${appointment.status.toLowerCase()} appointment`,
          400
        )
      );
    }

    const { assignedNurseId, appointmentDateTime, routeRegion } = req.body;

    if (!assignedNurseId) {
      return next(createHttpError('An active assignedNurseId is required', 400));
    }

    const nurse = await User.findById(assignedNurseId);
    if (!nurse || nurse.role !== 'Nurse' || !nurse.isActive) {
      return next(
        createHttpError('Assigned user must be an active registered Nurse', 400)
      );
    }

    const targetDate = appointmentDateTime
      ? new Date(appointmentDateTime)
      : new Date(appointment.appointmentDateTime);

    if (Number.isNaN(targetDate.getTime())) {
      return next(createHttpError('Invalid appointmentDateTime value', 400));
    }

    // Strict +/- 60-minute double-booking prevention
    const conflictingAppointment = await findNurseSchedulingConflict({
      nurseId: nurse._id,
      targetDate,
      excludeAppointmentId: appointment._id,
    });

    if (conflictingAppointment) {
      return next(
        createHttpError(
          'Scheduling Conflict: Nurse is already assigned to another patient within this 1-hour slot.',
          409
        )
      );
    }

    appointment.assignedNurseId = nurse._id;
    appointment.appointmentDateTime = targetDate;
    if (routeRegion !== undefined) {
      appointment.routeRegion = String(routeRegion).trim();
    } else if (!appointment.routeRegion && nurse.currentRegion) {
      appointment.routeRegion = nurse.currentRegion;
    }
    appointment.status = 'Scheduled';

    await appointment.save();

    const populated = await populateAppointment(Appointment.findById(appointment._id));

    return res.status(200).json({
      success: true,
      message: `Nurse ${nurse.name} assigned and appointment scheduled`,
      data: {
        appointment: populated.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Updates the operational lifecycle status of an appointment (`Scheduled`, `Active`,
 * `Cancelled`, `Completed`). Nurses may only update appointments assigned to them.
 *
 * @route   PATCH /api/appointments/:id/status
 * @access  Private (Admin, Nurse)
 * @async
 * @function updateAppointmentStatus
 * @param {import('express').Request} req - Express request object containing `:id`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const updateAppointmentStatus = async (req, res, next) => {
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
      return next(createHttpError('Invalid appointment identifier', 400));
    }

    const { status } = req.body || {};

    if (!status || !UPDATABLE_STATUSES.includes(status)) {
      return next(
        createHttpError(
          `Invalid status. Permitted transitions: ${UPDATABLE_STATUSES.join(', ')}`,
          400
        )
      );
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return next(createHttpError('Invalid appointment identifier', 400));
    }

    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return next(createHttpError('Appointment not found', 404));
    }

    if (
      req.user.role === 'Nurse' &&
      (!appointment.assignedNurseId ||
        appointment.assignedNurseId.toString() !== req.user._id.toString())
    ) {
      return next(
        createHttpError(
          'Access denied: Nurses can only update status for their own assigned appointments',
          403
        )
      );
    }

    appointment.status = status;
    await appointment.save();

    const populated = await populateAppointment(Appointment.findById(appointment._id));

    return res.status(200).json({
      success: true,
      message: `Appointment status updated to ${status}`,
      data: {
        appointment: populated.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getAllAppointments,
  getActiveNurses,
  getActivePatients,
  createAppointment,
  assignNurseToAppointment,
  updateAppointmentStatus,
  getConflictWindow,
  findNurseSchedulingConflict,
};
