const mongoose = require('mongoose');

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const SRI_LANKAN_PHONE_REGEX = /^0\d{9}$/;
const APPLICATION_STATUSES = ['Pending', 'Approved', 'Rejected'];

/**
 * Mongoose Schema representing public Registered Nursing Officer recruitment
 * applications submitted with qualification certificates for Admin review.
 */
const nurseApplicationSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters long'],
      maxlength: [120, 'Full name cannot exceed 120 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      lowercase: true,
      trim: true,
      match: [EMAIL_REGEX, 'Please provide a valid email address'],
    },
    mobileNumber: {
      type: String,
      required: [true, 'Mobile number is required'],
      trim: true,
      match: [
        SRI_LANKAN_PHONE_REGEX,
        'Please provide a valid 10-digit Sri Lankan mobile number starting with 0',
      ],
    },
    slmcNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [60, 'SLMC registration number cannot exceed 60 characters'],
      default: '',
    },
    qualifications: {
      type: String,
      required: [true, 'Qualifications summary is required'],
      trim: true,
      minlength: [5, 'Please provide a brief qualifications summary'],
      maxlength: [2000, 'Qualifications summary cannot exceed 2000 characters'],
    },
    certificateUrl: {
      type: String,
      required: [true, 'Qualification certificate upload is required'],
      trim: true,
    },
    certificateUrls: {
      type: [String],
      default: [],
      validate: {
        validator: (urls) => Array.isArray(urls) && urls.length <= 5,
        message: 'A maximum of 5 qualification certificates may be attached',
      },
    },
    status: {
      type: String,
      enum: {
        values: APPLICATION_STATUSES,
        message: 'Status must be one of: Pending, Approved, Rejected',
      },
      default: 'Pending',
      required: true,
    },
    generatedInviteCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        if (
          (!Array.isArray(ret.certificateUrls) || ret.certificateUrls.length === 0) &&
          ret.certificateUrl
        ) {
          ret.certificateUrls = [ret.certificateUrl];
        }
        delete ret.__v;
        return ret;
      },
    },
  }
);

nurseApplicationSchema.index({ status: 1, createdAt: -1 });
nurseApplicationSchema.index({ email: 1, createdAt: -1 });

const NurseApplication = mongoose.model('NurseApplication', nurseApplicationSchema);

module.exports = NurseApplication;
module.exports.APPLICATION_STATUSES = APPLICATION_STATUSES;
module.exports.SRI_LANKAN_PHONE_REGEX = SRI_LANKAN_PHONE_REGEX;
module.exports.EMAIL_REGEX = EMAIL_REGEX;
