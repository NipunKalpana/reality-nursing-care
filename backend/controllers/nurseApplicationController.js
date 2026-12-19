const crypto = require('crypto');
const mongoose = require('mongoose');
const NurseApplication = require('../models/NurseApplication');
const { EMAIL_REGEX, SRI_LANKAN_PHONE_REGEX } = NurseApplication;
const User = require('../models/User');
const OtpVerification = require('../models/OtpVerification');
const {
  resolveUploadedFileUrl,
  removeUploadedFilesQuietly,
} = require('../middleware/uploadMiddleware');
const { createUniqueNurseInviteCode } = require('../utils/nurseInviteHelper');
const { sendNurseInviteEmail, sendOtpEmail } = require('../utils/emailService');

const OTP_EXPIRY_MS = 10 * 60 * 1000;

const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isDatabaseConnected = () => mongoose.connection.readyState === 1;

const generateSixDigitOtp = () => crypto.randomInt(100000, 1000000).toString();

const hashOtpCode = (otpCode) =>
  crypto.createHash('sha256').update(String(otpCode || '').trim()).digest('hex');

/**
 * Ensures the applicant email is not already tied to a pending/approved
 * NurseApplication or an existing platform User account.
 *
 * @async
 * @param {string} normalizedEmail - Lowercased, trimmed applicant email.
 */
const ensureApplicationEmailEligible = async (normalizedEmail) => {
  const existingApplication = await NurseApplication.findOne({
    email: normalizedEmail,
    status: { $in: ['Pending', 'Approved'] },
  }).select('_id status');

  if (existingApplication) {
    if (existingApplication.status === 'Pending') {
      throw createHttpError(
        'An active pending nursing application already exists for this email address.',
        409
      );
    }
    throw createHttpError(
      'A nursing application with this email address has already been approved. Please check your email for your onboarding code.',
      409
    );
  }

  const existingUser = await User.findOne({ email: normalizedEmail }).select('_id');
  if (existingUser) {
    throw createHttpError(
      'An account with this email address already exists.',
      409
    );
  }
};

/**
 * Verifies a 6-digit OTP code for the nurse-application verification flow.
 *
 * @async
 * @param {string} normalizedEmail - Lowercased, trimmed applicant email.
 * @param {string} otp - Submitted 6-digit OTP code.
 * @returns {Promise<import('mongoose').Document>} Matching OTP verification document.
 */
const verifyApplicationOtp = async (normalizedEmail, otp) => {
  const cleanOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    throw createHttpError('Please enter a valid 6-digit verification code', 400);
  }

  const record = await OtpVerification.findOne({
    email: normalizedEmail,
    purpose: 'nurse-application',
  }).sort({ createdAt: -1 });

  if (!record) {
    throw createHttpError(
      'Verification code not found or expired. Please request a new code.',
      400
    );
  }

  if (new Date(record.expiresAt).getTime() <= Date.now()) {
    await OtpVerification.deleteOne({ _id: record._id }).catch(() => {});
    throw createHttpError(
      'Verification code has expired. Please request a new code.',
      400
    );
  }

  const submittedHashBuf = Buffer.from(hashOtpCode(cleanOtp), 'utf8');
  const storedHashBuf = Buffer.from(record.otpHash, 'utf8');
  if (
    submittedHashBuf.length !== storedHashBuf.length ||
    !crypto.timingSafeEqual(submittedHashBuf, storedHashBuf)
  ) {
    throw createHttpError(
      'Invalid verification code. Please check and try again.',
      401
    );
  }

  return record;
};

const getUploadedFiles = (req) => {
  if (Array.isArray(req.files) && req.files.length > 0) {
    return req.files;
  }
  if (req.file) {
    return [req.file];
  }
  return [];
};

/**
 * Sends a 6-digit email verification OTP prior to submitting a public
 * Registered Nursing Officer recruitment application.
 *
 * @route   POST /api/nurse-applications/send-otp
 * @access  Public
 * @async
 * @function sendNurseApplicationOtp
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const sendNurseApplicationOtp = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const { fullName, email, mobileNumber } = req.body || {};
    const cleanFullName = String(fullName || '').trim();
    const normalizedEmail = String(email || '').toLowerCase().trim();
    const cleanMobile = String(mobileNumber || '').trim();

    if (cleanFullName.length < 2) {
      return next(
        createHttpError('Full name must be at least 2 characters long', 400)
      );
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return next(createHttpError('Please provide a valid email address', 400));
    }

    if (!SRI_LANKAN_PHONE_REGEX.test(cleanMobile)) {
      return next(
        createHttpError(
          'Please provide a valid 10-digit Sri Lankan mobile number starting with 0',
          400
        )
      );
    }

    await ensureApplicationEmailEligible(normalizedEmail);

    await OtpVerification.deleteMany({
      email: normalizedEmail,
      purpose: 'nurse-application',
    });

    const otpCode = generateSixDigitOtp();
    await OtpVerification.create({
      email: normalizedEmail,
      otpHash: hashOtpCode(otpCode),
      purpose: 'nurse-application',
      role: 'Nurse',
      expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
    });

    const emailResult = await sendOtpEmail(
      normalizedEmail,
      cleanFullName,
      otpCode,
      'Nurse Application Verification'
    );

    return res.status(200).json({
      success: true,
      message: emailResult.sent
        ? `A 6-digit verification code has been sent to ${normalizedEmail}.`
        : `Verification code generated for ${normalizedEmail}. Email delivery fell back to server console logs.`,
      data: {
        requiresOtp: true,
        email: normalizedEmail,
        emailSent: Boolean(emailResult.sent),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Submits a public Registered Nursing Officer recruitment application with up to 5
 * uploaded qualification certificates (.pdf/.jpg/.jpeg/.png) after verifying
 * the applicant's 6-digit email OTP.
 *
 * @route   POST /api/nurse-applications
 * @access  Public
 * @async
 * @function submitNurseApplication
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const submitNurseApplication = async (req, res, next) => {
  const uploadedFiles = getUploadedFiles(req);
  try {
    if (!isDatabaseConnected()) {
      await removeUploadedFilesQuietly(uploadedFiles);
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const {
      fullName,
      email,
      mobileNumber,
      slmcNumber = '',
      qualifications,
      otp,
    } = req.body || {};

    if (uploadedFiles.length === 0) {
      return next(
        createHttpError(
          'At least one qualification certificate upload (.pdf, .jpg, .jpeg, or .png) is required',
          400
        )
      );
    }

    if (uploadedFiles.length > 5) {
      await removeUploadedFilesQuietly(uploadedFiles);
      return next(
        createHttpError(
          'You can upload a maximum of 5 qualification certificates',
          400
        )
      );
    }

    if (!fullName || !email || !mobileNumber || !qualifications) {
      await removeUploadedFilesQuietly(uploadedFiles);
      return next(
        createHttpError(
          'Full name, email, mobile number, and qualifications summary are required',
          400
        )
      );
    }

    if (!otp) {
      await removeUploadedFilesQuietly(uploadedFiles);
      return next(
        createHttpError('6-digit email verification OTP is required', 400)
      );
    }

    const cleanFullName = String(fullName).trim();
    const normalizedEmail = String(email).toLowerCase().trim();
    const cleanMobile = String(mobileNumber).trim();
    const cleanQualifications = String(qualifications).trim();

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      await removeUploadedFilesQuietly(uploadedFiles);
      return next(createHttpError('Please provide a valid email address', 400));
    }

    if (!SRI_LANKAN_PHONE_REGEX.test(cleanMobile)) {
      await removeUploadedFilesQuietly(uploadedFiles);
      return next(
        createHttpError(
          'Please provide a valid 10-digit Sri Lankan mobile number starting with 0',
          400
        )
      );
    }

    await ensureApplicationEmailEligible(normalizedEmail);
    await verifyApplicationOtp(normalizedEmail, otp);

    const certificateUrls = uploadedFiles
      .map(resolveUploadedFileUrl)
      .filter(Boolean);

    const application = await NurseApplication.create({
      fullName: cleanFullName,
      email: normalizedEmail,
      mobileNumber: cleanMobile,
      slmcNumber: String(slmcNumber || '').trim(),
      qualifications: cleanQualifications,
      certificateUrl: certificateUrls[0],
      certificateUrls,
      status: 'Pending',
    });

    await OtpVerification.deleteMany({
      email: normalizedEmail,
      purpose: 'nurse-application',
    });

    return res.status(201).json({
      success: true,
      message:
        'Email verified and Nursing Officer application submitted successfully. Our Clinic Administrator will review your credentials and email your onboarding code once approved.',
      data: {
        application: application.toJSON(),
      },
    });
  } catch (error) {
    await removeUploadedFilesQuietly(uploadedFiles);
    return next(error);
  }
};

/**
 * Lists all Registered Nursing Officer recruitment applications sorted newest first.
 *
 * @route   GET /api/nurse-applications
 * @access  Private (Admin only)
 * @async
 * @function getNurseApplications
 * @param {import('express').Request} _req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getNurseApplications = async (_req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const docs = await NurseApplication.find()
      .sort({ createdAt: -1 })
      .populate('reviewedBy', 'name email');

    return res.status(200).json({
      success: true,
      count: docs.length,
      data: {
        applications: docs.map((doc) => doc.toJSON()),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Approves a pending NurseApplication, automatically generates a unique one-time
 * NurseInviteCode (`NRS-XXXX-XX`) assigned to the applicant's full name, and
 * dispatches the onboarding invite email via `.tech` SMTP.
 *
 * @route   PATCH /api/nurse-applications/:id/approve
 * @access  Private (Admin only)
 * @async
 * @function approveNurseApplication
 * @param {import('express').Request} req - Express request object containing `:id`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const approveNurseApplication = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(createHttpError('Invalid nurse application identifier', 400));
    }

    const application = await NurseApplication.findById(req.params.id);
    if (!application) {
      return next(createHttpError('Nurse application not found', 404));
    }

    if (application.status !== 'Pending') {
      return next(
        createHttpError(
          `Application cannot be approved because its status is already '${application.status}'`,
          400
        )
      );
    }

    const inviteCode = await createUniqueNurseInviteCode({
      createdBy: req.user._id,
      assignedNote: application.fullName,
    });

    application.status = 'Approved';
    application.generatedInviteCode = inviteCode.code;
    application.reviewedBy = req.user._id;
    application.reviewedAt = new Date();
    await application.save();

    await application.populate('reviewedBy', 'name email');
    await inviteCode.populate('createdBy', 'name email');

    const emailResult = await sendNurseInviteEmail(
      application.email,
      application.fullName,
      inviteCode.code
    );

    const statusDetail = emailResult.sent
      ? `Invite code ${inviteCode.code} emailed to ${application.email}.`
      : `Invite code ${inviteCode.code} generated (email fallback logged on server).`;

    return res.status(200).json({
      success: true,
      message: `${application.fullName} approved. ${statusDetail}`,
      data: {
        application: application.toJSON(),
        inviteCode: inviteCode.toJSON(),
        emailSent: Boolean(emailResult.sent),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Rejects a pending NurseApplication.
 *
 * @route   PATCH /api/nurse-applications/:id/reject
 * @access  Private (Admin only)
 * @async
 * @function rejectNurseApplication
 * @param {import('express').Request} req - Express request object containing `:id`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const rejectNurseApplication = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(createHttpError('Invalid nurse application identifier', 400));
    }

    const application = await NurseApplication.findById(req.params.id);
    if (!application) {
      return next(createHttpError('Nurse application not found', 404));
    }

    if (application.status !== 'Pending') {
      return next(
        createHttpError(
          `Application cannot be rejected because its status is already '${application.status}'`,
          400
        )
      );
    }

    application.status = 'Rejected';
    application.reviewedBy = req.user._id;
    application.reviewedAt = new Date();
    await application.save();

    await application.populate('reviewedBy', 'name email');

    return res.status(200).json({
      success: true,
      message: `${application.fullName}'s application marked as Rejected.`,
      data: {
        application: application.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  sendNurseApplicationOtp,
  submitNurseApplication,
  getNurseApplications,
  approveNurseApplication,
  rejectNurseApplication,
};
