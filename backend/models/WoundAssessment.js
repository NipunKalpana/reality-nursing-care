const mongoose = require('mongoose');

/**
 * Mongoose Schema representing a clinical wound assessment captured during
 * a home or in-center nursing visit (SRS REQ-WND-001 through REQ-WND-003).
 */
const woundAssessmentSchema = new mongoose.Schema(
  {
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: [true, 'Linked appointment reference is required'],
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
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required'],
    },
    nurseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Assessing nurse reference is required'],
    },
    length: {
      type: Number,
      required: [true, 'Wound length (cm) is required'],
      min: [0.1, 'Wound length must be at least 0.1 cm'],
    },
    width: {
      type: Number,
      required: [true, 'Wound width (cm) is required'],
      min: [0.1, 'Wound width must be at least 0.1 cm'],
    },
    surfaceArea: {
      type: Number,
      min: [0.01, 'Computed surface area must be positive'],
    },
    woundPhotoUrl: {
      type: String,
      trim: true,
      default: null,
    },
    clinicalNotes: {
      type: String,
      trim: true,
      maxlength: [2000, 'Clinical notes cannot exceed 2000 characters'],
      default: '',
    },
    digitalSignature: {
      type: String,
      required: [true, 'Nurse digital signature confirmation is required'],
      trim: true,
      minlength: [2, 'Digital signature must be at least 2 characters'],
      maxlength: [150, 'Digital signature cannot exceed 150 characters'],
    },
    recordedAt: {
      type: Date,
      default: Date.now,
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

woundAssessmentSchema.index({ patientId: 1, recordedAt: 1 });
woundAssessmentSchema.index({ patientId: 1, rootCaseId: 1, recordedAt: 1 });
woundAssessmentSchema.index({ appointmentId: 1 });

/**
 * Strictly computes surfaceArea = Number((length * width).toFixed(2))
 * prior to validation and persistence (SRS REQ-WND-002).
 */
woundAssessmentSchema.pre('validate', function () {
  const len = Number(this.length);
  const wid = Number(this.width);
  if (Number.isFinite(len) && Number.isFinite(wid) && len > 0 && wid > 0) {
    this.surfaceArea = Number((len * wid).toFixed(2));
  }
});

woundAssessmentSchema.pre('save', function () {
  const len = Number(this.length);
  const wid = Number(this.width);
  if (Number.isFinite(len) && Number.isFinite(wid) && len > 0 && wid > 0) {
    this.surfaceArea = Number((len * wid).toFixed(2));
  }
});

const WoundAssessment = mongoose.model('WoundAssessment', woundAssessmentSchema);

module.exports = WoundAssessment;
