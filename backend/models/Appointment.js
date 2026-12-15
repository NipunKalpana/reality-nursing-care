const mongoose = require('mongoose');

const VISIT_TYPES = ['Home Visit', 'In-Center'];
const APPOINTMENT_STATUSES = [
  'Unassigned',
  'Scheduled',
  'Active',
  'Cancelled',
  'Completed',
];

/**
 * Mongoose Schema representing a patient clinical appointment and nurse dispatch record
 * in alignment with the Reality Nursing Care Center SRS Class Diagram.
 */
const appointmentSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required'],
    },
    triageTicketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TriageTicket',
      default: null,
    },
    rootCaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TriageTicket',
      default: null,
    },
    woundLabel: {
      type: String,
      trim: true,
      maxlength: [120, 'Wound label cannot exceed 120 characters'],
      default: '',
    },
    assignedNurseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    suggestedNurseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    appointmentDateTime: {
      type: Date,
      required: [true, 'Appointment date and time are required'],
    },
    visitType: {
      type: String,
      enum: {
        values: VISIT_TYPES,
        message: 'Visit type must be either Home Visit or In-Center',
      },
      default: 'Home Visit',
      required: true,
    },
    status: {
      type: String,
      enum: {
        values: APPOINTMENT_STATUSES,
        message:
          'Status must be one of: Unassigned, Scheduled, Active, Cancelled, Completed',
      },
      default: 'Unassigned',
      required: true,
    },
    routeRegion: {
      type: String,
      trim: true,
      maxlength: [100, 'Route region cannot exceed 100 characters'],
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [2000, 'Clinical notes cannot exceed 2000 characters'],
      default: '',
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

// Index supporting fast double-booking conflict queries per nurse and time window
appointmentSchema.index({ assignedNurseId: 1, appointmentDateTime: 1, status: 1 });
appointmentSchema.index({ rootCaseId: 1, createdAt: -1 });

const Appointment = mongoose.model('Appointment', appointmentSchema);

module.exports = Appointment;
module.exports.VISIT_TYPES = VISIT_TYPES;
module.exports.APPOINTMENT_STATUSES = APPOINTMENT_STATUSES;
