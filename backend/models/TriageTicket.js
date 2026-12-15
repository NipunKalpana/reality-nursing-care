const mongoose = require('mongoose');

const SRI_LANKAN_PHONE_REGEX = /^0\d{9}$/;
const TRIAGE_STATUSES = ['Pending', 'Approved', 'Rejected'];
const OVERDUE_THRESHOLD_MS = 15 * 60 * 1000; // 15 minutes per SRS REQ-TRG-003

/**
 * Mongoose Schema representing a public patient triage request submitted
 * prior to authenticated onboarding.
 */
const triageTicketSchema = new mongoose.Schema(
  {
    patientName: {
      type: String,
      required: [true, 'Patient full name is required'],
      trim: true,
      minlength: [2, 'Patient name must be at least 2 characters long'],
      maxlength: [120, 'Patient name cannot exceed 120 characters'],
    },
    mobileNumber: {
      type: String,
      required: [true, 'Mobile number is required'],
      trim: true,
      match: [
        SRI_LANKAN_PHONE_REGEX,
        'Please provide a valid 10-digit Sri Lankan phone number starting with 0',
      ],
    },
    homeAddress: {
      type: String,
      required: [true, 'Home address is required'],
      trim: true,
      minlength: [5, 'Home address must be at least 5 characters long'],
      maxlength: [300, 'Home address cannot exceed 300 characters'],
    },
    description: {
      type: String,
      required: [true, 'Wound condition or symptoms description is required'],
      trim: true,
      minlength: [5, 'Description must be at least 5 characters long'],
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    initialWoundPhotoUrl: {
      type: String,
      trim: true,
      default: null,
    },
    status: {
      type: String,
      enum: {
        values: TRIAGE_STATUSES,
        message: 'Status must be one of: Pending, Approved, Rejected',
      },
      default: 'Pending',
      required: true,
    },
    convertedPatientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    parentCaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TriageTicket',
      default: null,
    },
    woundLabel: {
      type: String,
      trim: true,
      maxlength: [120, 'Wound label cannot exceed 120 characters'],
      default: 'Primary Wound Case',
    },
    isFollowUp: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      virtuals: true,
    },
  }
);

/**
 * Computed virtual property indicating whether a Pending ticket has exceeded
 * the 15-minute clinical triage SLA threshold (SRS REQ-TRG-003).
 */
triageTicketSchema.virtual('isOverdue').get(function () {
  if (this.status !== 'Pending' || !this.createdAt) {
    return false;
  }
  return Date.now() - new Date(this.createdAt).getTime() > OVERDUE_THRESHOLD_MS;
});

triageTicketSchema.index({ parentCaseId: 1, createdAt: -1 });

const TriageTicket = mongoose.model('TriageTicket', triageTicketSchema);

module.exports = TriageTicket;
module.exports.SRI_LANKAN_PHONE_REGEX = SRI_LANKAN_PHONE_REGEX;
module.exports.TRIAGE_STATUSES = TRIAGE_STATUSES;
module.exports.OVERDUE_THRESHOLD_MS = OVERDUE_THRESHOLD_MS;
