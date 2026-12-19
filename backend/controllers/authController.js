const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { EMAIL_REGEX } = require('../models/User');
const InventoryItem = require('../models/InventoryItem');
const TriageTicket = require('../models/TriageTicket');
const Appointment = require('../models/Appointment');
const NurseInviteCode = require('../models/NurseInviteCode');
const OtpVerification = require('../models/OtpVerification');
const { createUniqueNurseInviteCode } = require('../utils/nurseInviteHelper');
const { sendOtpEmail } = require('../utils/emailService');

const PHONE_REGEX = /^0\d{9}$/;
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

const ROLE_NORMALIZATION_MAP = {
  patient: 'Patient',
  nurse: 'Nurse',
  admin: 'Admin',
};

const PORTAL_REJECTION_MESSAGES = {
  Nurse:
    'Access denied: This portal is strictly for Registered Nursing Officers. Please sign in through the correct portal.',
  Admin:
    'Access denied: This portal is strictly for Clinic Administrators. Please sign in through the correct portal.',
  Patient:
    'Access denied: Staff accounts cannot sign in via the Patient Portal. Please use the appropriate staff portal.',
};

/**
 * Generates a cryptographically random 6-digit numeric OTP string.
 *
 * @returns {string} 6-digit OTP code.
 */
const generateSixDigitOtp = () => crypto.randomInt(100000, 1000000).toString();

/**
 * Computes a SHA-256 hex digest for an OTP code.
 *
 * @param {string} otpCode - Plaintext 6-digit OTP.
 * @returns {string} Hex digest.
 */
const hashOtpCode = (otpCode) =>
  crypto.createHash('sha256').update(String(otpCode || '').trim()).digest('hex');

/**
 * Issues and persists a fresh 6-digit OTP verification record (replacing any
 * prior OTPs for the same email, purpose, and role).
 *
 * @async
 * @param {object} params - OTP parameters.
 * @param {string} params.email - Normalized email address.
 * @param {'register'|'login'|'reset'} params.purpose - Verification flow purpose.
 * @param {'Patient'|'Nurse'|'Admin'} params.role - Portal role.
 * @param {object|null} [params.pendingPayload=null] - Deferred registration data.
 * @returns {Promise<string>} Plaintext 6-digit OTP to email.
 */
const issueOtpRecord = async ({ email, purpose, role, pendingPayload = null }) => {
  await OtpVerification.deleteMany({ email, purpose, role });
  const otpCode = generateSixDigitOtp();
  await OtpVerification.create({
    email,
    otpHash: hashOtpCode(otpCode),
    purpose,
    role,
    pendingPayload,
    expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
  });
  return otpCode;
};

/**
 * Validates a submitted 6-digit OTP against the stored OtpVerification record.
 *
 * @async
 * @param {object} params - Verification lookup parameters.
 * @param {string} params.email - Normalized email address.
 * @param {string} params.otp - Submitted 6-digit OTP.
 * @param {'register'|'login'|'reset'} params.purpose - Verification flow purpose.
 * @param {'Patient'|'Nurse'|'Admin'} [params.role] - Expected role.
 * @returns {Promise<import('mongoose').Document>} Matching OTP verification document.
 */
const verifyOtpRecord = async ({ email, otp, purpose, role }) => {
  const cleanOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    throw createHttpError('Please enter a valid 6-digit verification code', 400);
  }

  const filter = { email, purpose };
  if (role) {
    filter.role = role;
  }

  const record = await OtpVerification.findOne(filter).sort({ createdAt: -1 });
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
    throw createHttpError('Invalid verification code. Please check and try again.', 401);
  }

  return record;
};

/**
 * Performs a constant-time comparison between a submitted authorization code
 * and the expected server environment secret.
 *
 * @param {string|undefined} provided - Authorization code submitted by client.
 * @param {string|undefined} expected - Configured authorization code from environment.
 * @returns {boolean} True when both values are non-empty and match exactly.
 */
const matchesAccessCode = (provided, expected) => {
  if (!provided || !expected || typeof provided !== 'string') {
    return false;
  }
  const providedBuf = Buffer.from(provided.trim(), 'utf8');
  const expectedBuf = Buffer.from(expected.trim(), 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
};

/**
 * Constructs an Error with an explicit HTTP status code.
 *
 * @param {string} message - Error description returned to the client.
 * @param {number} statusCode - HTTP status code.
 * @returns {Error & { statusCode: number }} Error instance for centralized middleware.
 */
const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Verifies that Mongoose has an active MongoDB connection before executing queries.
 *
 * @returns {boolean} True when Mongoose readyState is connected (1).
 */
const isDatabaseConnected = () => mongoose.connection.readyState === 1;

/**
 * Generates a signed JSON Web Token for an authenticated user.
 *
 * @param {import('mongoose').Document & { _id: object, role: string }} user - User document.
 * @returns {string} Signed JWT string.
 * @throws {Error} When JWT_SECRET is missing from the server environment.
 */
const generateToken = (user) => {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw createHttpError('Server authentication configuration error', 500);
  }

  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    jwtSecret,
    { expiresIn: process.env.JWT_EXPIRE || '1d' }
  );
};

/**
 * Validates registration inputs, portal access codes, and email uniqueness.
 *
 * @async
 * @param {object} body - Request body fields.
 * @returns {Promise<{ role: 'Patient'|'Nurse'|'Admin', userPayload: object, validNurseInviteDoc: object|null }>}
 */
const validateAndPrepareRegistration = async (body) => {
  const {
    name,
    email,
    password,
    role: rawRole = 'Patient',
    mobileNumber = '',
    homeAddress = '',
    registrationNumber = '',
    currentRegion = '',
    staffAccessCode = '',
    nurseAccessCode = '',
    adminAccessCode = '',
  } = body || {};

  if (!name || !email || !password) {
    throw createHttpError('Name, email, and password are required fields', 400);
  }

  if (String(name).trim().length < 2) {
    throw createHttpError('Name must be at least 2 characters long', 400);
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    throw createHttpError('Please provide a valid email address', 400);
  }

  if (String(password).length < 8) {
    throw createHttpError('Password must be at least 8 characters long', 400);
  }

  const role = ROLE_NORMALIZATION_MAP[String(rawRole || '').trim().toLowerCase()];
  if (!role) {
    throw createHttpError(
      'Invalid role selected. Permitted roles: Patient, Nurse, Admin',
      400
    );
  }

  let validNurseInviteDoc = null;

  if (role === 'Nurse') {
    const submittedNurseCode = String(staffAccessCode || nurseAccessCode || '')
      .trim()
      .toUpperCase();

    if (!submittedNurseCode) {
      throw createHttpError(
        'Invalid, expired, or already-used Nurse Registration Code. Please request a new code from the Clinic Administrator.',
        401
      );
    }

    validNurseInviteDoc = await NurseInviteCode.findOne({
      code: submittedNurseCode,
      status: 'Active',
    });

    if (!validNurseInviteDoc) {
      throw createHttpError(
        'Invalid, expired, or already-used Nurse Registration Code. Please request a new code from the Clinic Administrator.',
        401
      );
    }

    if (
      !String(registrationNumber || '').trim() ||
      !String(currentRegion || '').trim()
    ) {
      throw createHttpError(
        'SLNC registration number and assigned region are required for Nurse accounts',
        400
      );
    }
  }

  if (role === 'Admin') {
    const submittedAdminCode = String(adminAccessCode || staffAccessCode || '');
    if (!matchesAccessCode(submittedAdminCode, process.env.ADMIN_ACCESS_CODE)) {
      throw createHttpError('Invalid Clinic Administrator Authorization Code', 403);
    }
  }

  const cleanMobile = String(mobileNumber || '').trim();
  if (cleanMobile && !PHONE_REGEX.test(cleanMobile)) {
    throw createHttpError(
      'Please provide a valid 10-digit Sri Lankan mobile number starting with 0',
      400
    );
  }

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw createHttpError('An account with this email already exists', 409);
  }

  const userPayload = {
    name: String(name).trim(),
    email: normalizedEmail,
    password: String(password),
    role,
    currentRegion: String(currentRegion || '').trim(),
  };

  if (role === 'Patient') {
    userPayload.mobileNumber = cleanMobile;
    userPayload.homeAddress = String(homeAddress || '').trim();
  } else if (role === 'Nurse') {
    userPayload.registrationNumber = String(registrationNumber).trim();
    if (cleanMobile) {
      userPayload.mobileNumber = cleanMobile;
    }
  }

  return { role, userPayload, validNurseInviteDoc };
};

/**
 * Persists a validated user account, atomically redeems any NurseInviteCode,
 * links matching prior patient triage/appointment records, and issues a JWT.
 *
 * @async
 * @param {object} params - Creation parameters.
 * @returns {Promise<{ user: import('mongoose').Document, token: string, linkedTriageCount: number }>}
 */
const finalizeUserCreation = async ({ role, userPayload, validNurseInviteDoc }) => {
  const user = await User.create(userPayload);

  if (role === 'Nurse' && validNurseInviteDoc) {
    const redeemed = await NurseInviteCode.findOneAndUpdate(
      { _id: validNurseInviteDoc._id, status: 'Active' },
      {
        $set: {
          status: 'Used',
          usedBy: user._id,
          usedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!redeemed) {
      await User.deleteOne({ _id: user._id }).catch(() => {});
      throw createHttpError(
        'Invalid, expired, or already-used Nurse Registration Code. Please request a new code from the Clinic Administrator.',
        401
      );
    }
  }

  let linkedTriageCount = 0;
  if (role === 'Patient' && userPayload.mobileNumber) {
    const matchingTickets = await TriageTicket.find({
      mobileNumber: userPayload.mobileNumber,
    }).select('_id');

    if (matchingTickets.length > 0) {
      const ticketIds = matchingTickets.map((t) => t._id);
      await TriageTicket.updateMany(
        { _id: { $in: ticketIds } },
        { $set: { convertedPatientId: user._id } }
      );
      await Appointment.updateMany(
        { triageTicketId: { $in: ticketIds } },
        { $set: { patientId: user._id } }
      );
      linkedTriageCount = ticketIds.length;
    }
  }

  const token = generateToken(user);
  return { user, token, linkedTriageCount };
};

/**
 * Registers a new Patient, Nurse, or Admin account directly.
 *
 * @route   POST /api/auth/register
 * @access  Public
 * @async
 * @function registerUser
 */
const registerUser = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const { role, userPayload, validNurseInviteDoc } =
      await validateAndPrepareRegistration(req.body);
    const { user, token, linkedTriageCount } = await finalizeUserCreation({
      role,
      userPayload,
      validNurseInviteDoc,
    });

    return res.status(201).json({
      success: true,
      message: `${role} account registered successfully`,
      data: {
        user: user.toJSON(),
        token,
        linkedTriageCount,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Step 1 of OTP-verified registration: validates all inputs, portal access codes,
 * and email uniqueness, then dispatches a 6-digit registration verification OTP.
 *
 * @route   POST /api/auth/register/send-otp
 * @access  Public
 * @async
 * @function sendRegistrationOtp
 */
const sendRegistrationOtp = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const { role, userPayload, validNurseInviteDoc } =
      await validateAndPrepareRegistration(req.body);

    const otpCode = await issueOtpRecord({
      email: userPayload.email,
      purpose: 'register',
      role,
      pendingPayload: {
        ...userPayload,
        nurseInviteCodeId: validNurseInviteDoc ? validNurseInviteDoc._id.toString() : null,
      },
    });

    const emailResult = await sendOtpEmail(
      userPayload.email,
      userPayload.name,
      otpCode,
      'Registration Verification'
    );

    return res.status(200).json({
      success: true,
      message: emailResult.sent
        ? `A 6-digit verification code has been sent to ${userPayload.email}.`
        : `Verification code generated for ${userPayload.email}. Email delivery fell back to server console logs.`,
      data: {
        requiresOtp: true,
        email: userPayload.email,
        role,
        emailSent: Boolean(emailResult.sent),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Step 2 of OTP-verified registration: verifies the 6-digit OTP, creates the
 * User account (consuming NurseInviteCode if Nurse), and returns JWT + session.
 *
 * @route   POST /api/auth/register/verify-otp
 * @access  Public
 * @async
 * @function verifyRegistrationOtp
 */
const verifyRegistrationOtp = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const { email, otp, role: rawRole, expectedRole } = req.body || {};
    if (!email || !otp) {
      return next(createHttpError('Email and 6-digit OTP code are required', 400));
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const roleHint = rawRole || expectedRole;
    const normalizedRole = roleHint
      ? ROLE_NORMALIZATION_MAP[String(roleHint).trim().toLowerCase()]
      : undefined;

    const otpRecord = await verifyOtpRecord({
      email: normalizedEmail,
      otp,
      purpose: 'register',
      role: normalizedRole,
    });

    const pending = otpRecord.pendingPayload;
    if (!pending || !pending.email) {
      return next(
        createHttpError(
          'Pending registration session expired. Please submit the registration form again.',
          400
        )
      );
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      await OtpVerification.deleteMany({ email: normalizedEmail, purpose: 'register' });
      return next(createHttpError('An account with this email already exists', 409));
    }

    let validNurseInviteDoc = null;
    if (pending.role === 'Nurse') {
      if (!pending.nurseInviteCodeId) {
        return next(
          createHttpError('Nurse invitation reference missing. Please register again.', 401)
        );
      }
      validNurseInviteDoc = await NurseInviteCode.findOne({
        _id: pending.nurseInviteCodeId,
        status: 'Active',
      });
      if (!validNurseInviteDoc) {
        return next(
          createHttpError(
            'Invalid, expired, or already-used Nurse Registration Code. Please request a new code from the Clinic Administrator.',
            401
          )
        );
      }
    }

    const { nurseInviteCodeId: _discarded, ...userPayload } = pending;
    const { user, token, linkedTriageCount } = await finalizeUserCreation({
      role: pending.role,
      userPayload,
      validNurseInviteDoc,
    });

    await OtpVerification.deleteMany({ email: normalizedEmail, purpose: 'register' });

    return res.status(201).json({
      success: true,
      message: `${pending.role} account verified and registered successfully`,
      data: {
        user: user.toJSON(),
        token,
        linkedTriageCount,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Step 1 of Login 2FA: verifies email, password, isActive, and expectedRole,
 * then emails a 6-digit 2FA OTP code.
 *
 * @route   POST /api/auth/login
 * @access  Public
 * @async
 * @function loginUser
 */
const loginUser = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const { email, password, expectedRole } = req.body || {};

    if (!email || !password) {
      return next(createHttpError('Please provide both email and password', 400));
    }

    let normalizedExpectedRole = null;
    if (expectedRole !== undefined && expectedRole !== null && String(expectedRole).trim() !== '') {
      normalizedExpectedRole =
        ROLE_NORMALIZATION_MAP[String(expectedRole).trim().toLowerCase()];
      if (!normalizedExpectedRole) {
        return next(createHttpError('Invalid portal role specified', 400));
      }
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!user) {
      return next(createHttpError('Invalid email or password', 401));
    }

    const isPasswordMatch = await user.matchPassword(password);
    if (!isPasswordMatch) {
      return next(createHttpError('Invalid email or password', 401));
    }

    if (!user.isActive) {
      const deactivatedMessage =
        user.role === 'Nurse'
          ? 'Your nursing officer account has been deactivated by the Clinic Administrator. Please contact management.'
          : 'Your account has been deactivated by the Clinic Administrator. Please contact management.';
      return next(createHttpError(deactivatedMessage, 403));
    }

    if (normalizedExpectedRole && user.role !== normalizedExpectedRole) {
      return next(
        createHttpError(
          PORTAL_REJECTION_MESSAGES[normalizedExpectedRole] ||
            'Access denied: Please sign in through your assigned role portal.',
          403
        )
      );
    }

    const otpCode = await issueOtpRecord({
      email: user.email,
      purpose: 'login',
      role: user.role,
    });

    const emailResult = await sendOtpEmail(
      user.email,
      user.name,
      otpCode,
      'Login 2FA Verification'
    );

    return res.status(200).json({
      success: true,
      message: emailResult.sent
        ? `A 6-digit 2FA verification code has been sent to ${user.email}.`
        : `2FA verification code generated for ${user.email}. Email delivery fell back to server console logs.`,
      data: {
        requiresOtp: true,
        email: user.email,
        role: user.role,
        emailSent: Boolean(emailResult.sent),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Step 2 of Login 2FA: verifies the 6-digit OTP + expectedRole and issues the JWT.
 *
 * @route   POST /api/auth/login/verify-otp
 * @access  Public
 * @async
 * @function verifyLoginOtp
 */
const verifyLoginOtp = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const { email, otp, expectedRole } = req.body || {};
    if (!email || !otp) {
      return next(createHttpError('Email and 6-digit OTP code are required', 400));
    }

    let normalizedExpectedRole = null;
    if (expectedRole !== undefined && expectedRole !== null && String(expectedRole).trim() !== '') {
      normalizedExpectedRole =
        ROLE_NORMALIZATION_MAP[String(expectedRole).trim().toLowerCase()];
      if (!normalizedExpectedRole) {
        return next(createHttpError('Invalid portal role specified', 400));
      }
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      return next(createHttpError('Account not found', 404));
    }

    if (!user.isActive) {
      const deactivatedMessage =
        user.role === 'Nurse'
          ? 'Your nursing officer account has been deactivated by the Clinic Administrator. Please contact management.'
          : 'Your account has been deactivated by the Clinic Administrator. Please contact management.';
      return next(createHttpError(deactivatedMessage, 403));
    }

    if (normalizedExpectedRole && user.role !== normalizedExpectedRole) {
      return next(
        createHttpError(
          PORTAL_REJECTION_MESSAGES[normalizedExpectedRole] ||
            'Access denied: Please sign in through your assigned role portal.',
          403
        )
      );
    }

    await verifyOtpRecord({
      email: normalizedEmail,
      otp,
      purpose: 'login',
      role: user.role,
    });

    await OtpVerification.deleteMany({
      email: normalizedEmail,
      purpose: 'login',
      role: user.role,
    });

    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: user.toJSON(),
        token,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Step 1 of Forgot Password OTP Reset: verifies email + expectedRole exist
 * and dispatches a 6-digit Password Reset OTP via email.
 *
 * @route   POST /api/auth/forgot-password/send-otp
 * @access  Public
 * @async
 * @function sendForgotPasswordOtp
 */
const sendForgotPasswordOtp = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const { email, expectedRole } = req.body || {};
    if (!email) {
      return next(createHttpError('Please enter your account email address', 400));
    }

    let normalizedExpectedRole = null;
    if (expectedRole !== undefined && expectedRole !== null && String(expectedRole).trim() !== '') {
      normalizedExpectedRole =
        ROLE_NORMALIZATION_MAP[String(expectedRole).trim().toLowerCase()];
      if (!normalizedExpectedRole) {
        return next(createHttpError('Invalid portal role specified', 400));
      }
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      return next(createHttpError('No account found with this email address', 404));
    }

    if (!user.isActive) {
      return next(
        createHttpError(
          'Your account has been deactivated by the Clinic Administrator. Please contact management.',
          403
        )
      );
    }

    if (normalizedExpectedRole && user.role !== normalizedExpectedRole) {
      return next(
        createHttpError(
          PORTAL_REJECTION_MESSAGES[normalizedExpectedRole] ||
            'Access denied: Please reset your password from your assigned role portal.',
          403
        )
      );
    }

    const otpCode = await issueOtpRecord({
      email: user.email,
      purpose: 'reset',
      role: user.role,
    });

    const emailResult = await sendOtpEmail(
      user.email,
      user.name,
      otpCode,
      'Password Reset'
    );

    return res.status(200).json({
      success: true,
      message: emailResult.sent
        ? `A 6-digit password reset code has been sent to ${user.email}.`
        : `Password reset code generated for ${user.email}. Email delivery fell back to server console logs.`,
      data: {
        email: user.email,
        role: user.role,
        emailSent: Boolean(emailResult.sent),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Step 2 of Forgot Password OTP Reset: verifies email, 6-digit OTP, and newPassword,
 * hashes newPassword using bcrypt (12 rounds via User schema), updates user, and invalidates OTP.
 *
 * @route   POST /api/auth/forgot-password/reset
 * @access  Public
 * @async
 * @function resetPasswordWithOtp
 */
const resetPasswordWithOtp = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const { email, otp, newPassword, expectedRole } = req.body || {};
    if (!email || !otp || !newPassword) {
      return next(
        createHttpError('Email, 6-digit OTP code, and new password are required', 400)
      );
    }

    if (String(newPassword).length < 8) {
      return next(
        createHttpError('New password must be at least 8 characters long', 400)
      );
    }

    let normalizedExpectedRole = null;
    if (expectedRole !== undefined && expectedRole !== null && String(expectedRole).trim() !== '') {
      normalizedExpectedRole =
        ROLE_NORMALIZATION_MAP[String(expectedRole).trim().toLowerCase()];
      if (!normalizedExpectedRole) {
        return next(createHttpError('Invalid portal role specified', 400));
      }
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!user) {
      return next(createHttpError('No account found with this email address', 404));
    }

    if (!user.isActive) {
      return next(
        createHttpError(
          'Your account has been deactivated by the Clinic Administrator. Please contact management.',
          403
        )
      );
    }

    if (normalizedExpectedRole && user.role !== normalizedExpectedRole) {
      return next(
        createHttpError(
          PORTAL_REJECTION_MESSAGES[normalizedExpectedRole] ||
            'Access denied: Please reset your password from your assigned role portal.',
          403
        )
      );
    }

    await verifyOtpRecord({
      email: normalizedEmail,
      otp,
      purpose: 'reset',
      role: user.role,
    });

    user.password = String(newPassword);
    await user.save();

    await OtpVerification.deleteMany({
      email: normalizedEmail,
      purpose: 'reset',
      role: user.role,
    });

    return res.status(200).json({
      success: true,
      message: 'Password reset successful. You can now sign in with your new password.',
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Retrieves the currently authenticated user's profile attached by the `protect` middleware.
 *
 * @route   GET /api/auth/me
 * @access  Private
 * @async
 * @function getUserProfile
 * @param {import('express').Request} req - Express request object containing `req.user`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getUserProfile = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(createHttpError('Authenticated user context not found', 401));
    }

    return res.status(200).json({
      success: true,
      data: {
        user: req.user,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Seeds initial academic and clinical demonstration accounts idempotently:
 * 1 Admin (`admin@realitycare.lk`), 2 Registered Nurses (`nurse1@realitycare.lk`,
 * `nurse2@realitycare.lk`), and 1 Patient (`patient@realitycare.lk`),
 * all configured with password `Password@123`.
 *
 * @route   POST /api/auth/seed
 * @access  Public (Development / Initial Setup)
 * @async
 * @function seedInitialUsers
 * @param {import('express').Request} _req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const seedInitialUsers = async (_req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI before seeding users.',
          503
        )
      );
    }

    const defaultPassword = 'Password@123';
    const seedAccounts = [
      {
        name: 'Dr. Aravinda Perera',
        email: 'admin@realitycare.lk',
        password: defaultPassword,
        role: 'Admin',
        currentRegion: 'Colombo',
        isActive: true,
      },
      {
        name: 'Nimali Fernando',
        email: 'nurse1@realitycare.lk',
        password: defaultPassword,
        role: 'Nurse',
        registrationNumber: 'SLNC-RN-2041',
        currentRegion: 'Colombo',
        isActive: true,
      },
      {
        name: 'Kasun Jayawardena',
        email: 'nurse2@realitycare.lk',
        password: defaultPassword,
        role: 'Nurse',
        registrationNumber: 'SLNC-RN-2089',
        currentRegion: 'Kandy',
        isActive: true,
      },
      {
        name: 'Samanthi Silva',
        email: 'patient@realitycare.lk',
        password: defaultPassword,
        role: 'Patient',
        currentRegion: 'Gampaha',
        isActive: true,
      },
    ];

    const createdUsers = [];
    const existingUsers = [];

    for (const account of seedAccounts) {
      const existing = await User.findOne({ email: account.email });
      if (existing) {
        existingUsers.push(existing.toJSON());
      } else {
        const created = await User.create(account);
        createdUsers.push(created.toJSON());
      }
    }

    // Idempotently seed 4 core medical inventory items if collection is empty
    let seededInventoryCount = 0;
    const existingInventoryCount = await InventoryItem.countDocuments();
    if (existingInventoryCount === 0) {
      const seedInventoryItems = [
        {
          itemName: 'Sterile Gauze Pads',
          sku: 'SKU-GAUZE-01',
          unit: 'pcs',
          globalStockCount: 120,
          safetyThresholdLimit: 30,
          unitPrice: 150,
        },
        {
          itemName: 'Insulin Vial 10ml',
          sku: 'SKU-INS-10',
          unit: 'vials',
          globalStockCount: 8,
          safetyThresholdLimit: 10,
          unitPrice: 1850,
        },
        {
          itemName: 'Surgical Sutures 3-0',
          sku: 'SKU-SUT-30',
          unit: 'rolls',
          globalStockCount: 45,
          safetyThresholdLimit: 15,
          unitPrice: 650,
        },
        {
          itemName: 'Antiseptic Povidone-Iodine',
          sku: 'SKU-ANT-01',
          unit: 'vials',
          globalStockCount: 24,
          safetyThresholdLimit: 10,
          unitPrice: 480,
        },
      ];
      const inserted = await InventoryItem.insertMany(seedInventoryItems);
      seededInventoryCount = inserted.length;
    }

    const statusCode = createdUsers.length > 0 || seededInventoryCount > 0 ? 201 : 200;
    const message =
      createdUsers.length > 0 || seededInventoryCount > 0
        ? `Seeded ${createdUsers.length} user(s) and ${seededInventoryCount} inventory item(s) successfully`
        : 'All initial demo users and inventory items already exist';

    return res.status(statusCode).json({
      success: true,
      message,
      data: {
        createdCount: createdUsers.length,
        existingCount: existingUsers.length,
        seededInventoryCount,
        users: [...createdUsers, ...existingUsers],
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Generates a unique, cryptographically random one-time Nurse registration code (`NRS-XXXX-XX`).
 *
 * @route   POST /api/auth/nurse-codes
 * @access  Private (Admin only)
 * @async
 * @function generateNurseInviteCode
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const generateNurseInviteCode = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const { assignedNote = '' } = req.body || {};

    const inviteCode = await createUniqueNurseInviteCode({
      createdBy: req.user._id,
      assignedNote,
    });

    await inviteCode.populate('createdBy', 'name email');

    return res.status(201).json({
      success: true,
      message: `One-time Nurse registration code ${inviteCode.code} generated`,
      data: {
        inviteCode: inviteCode.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Lists all generated one-time Nurse registration codes sorted newest-first,
 * populated with creator and redeeming nurse details.
 *
 * @route   GET /api/auth/nurse-codes
 * @access  Private (Admin only)
 * @async
 * @function getNurseInviteCodes
 * @param {import('express').Request} _req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getNurseInviteCodes = async (_req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const docs = await NurseInviteCode.find()
      .sort({ createdAt: -1 })
      .populate('createdBy', 'name email')
      .populate('usedBy', 'name email registrationNumber');

    return res.status(200).json({
      success: true,
      count: docs.length,
      data: {
        inviteCodes: docs.map((doc) => doc.toJSON()),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Revokes an unused (`Active`) Nurse registration code so it can no longer be redeemed.
 *
 * @route   PATCH /api/auth/nurse-codes/:id/revoke
 * @access  Private (Admin only)
 * @async
 * @function revokeNurseInviteCode
 * @param {import('express').Request} req - Express request object containing `:id`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const revokeNurseInviteCode = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const inviteCode = await NurseInviteCode.findById(req.params.id);
    if (!inviteCode) {
      return next(createHttpError('Nurse registration code not found', 404));
    }

    if (inviteCode.status !== 'Active') {
      return next(
        createHttpError(
          `Cannot revoke code because its status is already '${inviteCode.status}'`,
          400
        )
      );
    }

    inviteCode.status = 'Revoked';
    await inviteCode.save();

    await inviteCode.populate('createdBy', 'name email');
    await inviteCode.populate('usedBy', 'name email registrationNumber');

    return res.status(200).json({
      success: true,
      message: `Code ${inviteCode.code} has been revoked`,
      data: {
        inviteCode: inviteCode.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Retrieves all Registered Nursing Officer accounts (excluding password hashes),
 * sorted newest first for the Clinic Administrator staff roster.
 *
 * @route   GET /api/auth/nurses
 * @access  Private (Admin only)
 * @async
 * @function getRegisteredNurses
 * @param {import('express').Request} _req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getRegisteredNurses = async (_req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const nurses = await User.find({ role: 'Nurse' })
      .select('name email mobileNumber registrationNumber currentRegion isActive createdAt updatedAt role')
      .sort({ createdAt: -1 });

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
 * Toggles the active/suspended status (`isActive`) of a Registered Nursing
 * Officer account. Strictly prevents modification of Admin or Patient accounts.
 *
 * @route   PATCH /api/auth/nurses/:id/toggle-status
 * @access  Private (Admin only)
 * @async
 * @function toggleNurseActiveStatus
 * @param {import('express').Request} req - Express request object containing `:id`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const toggleNurseActiveStatus = async (req, res, next) => {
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
      return next(createHttpError('Invalid nursing officer identifier', 400));
    }

    const nurse = await User.findById(req.params.id).select('-password');
    if (!nurse) {
      return next(createHttpError('Nursing officer account not found', 404));
    }

    if (nurse.role !== 'Nurse') {
      return next(
        createHttpError(
          'Access denied: Only Registered Nursing Officer accounts can be managed here.',
          403
        )
      );
    }

    nurse.isActive = !nurse.isActive;
    await nurse.save();

    const sanitizedNurse =
      typeof nurse.toObject === 'function' ? nurse.toObject() : { ...nurse };
    delete sanitizedNurse.password;

    return res.status(200).json({
      success: true,
      message: nurse.isActive
        ? `${nurse.name}'s nursing officer account has been activated.`
        : `${nurse.name}'s nursing officer account has been suspended.`,
      data: {
        nurse: sanitizedNurse,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Permanently deletes a Registered Nursing Officer account and unassigns any
 * uncompleted appointments linked to that nurse back to `Unassigned` so no
 * active patient visits are stranded. Prevents deletion of non-Nurse accounts.
 *
 * @route   DELETE /api/auth/nurses/:id
 * @access  Private (Admin only)
 * @async
 * @function deleteNurseAccount
 * @param {import('express').Request} req - Express request object containing `:id`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const deleteNurseAccount = async (req, res, next) => {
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
      return next(createHttpError('Invalid nursing officer identifier', 400));
    }

    const nurse = await User.findById(req.params.id).select('-password');
    if (!nurse) {
      return next(createHttpError('Nursing officer account not found', 404));
    }

    if (nurse.role !== 'Nurse') {
      return next(
        createHttpError(
          'Access denied: Only Registered Nursing Officer accounts can be deleted here. Administrator accounts cannot be deleted.',
          403
        )
      );
    }

    const unassignedResult = await Appointment.updateMany(
      {
        assignedNurseId: nurse._id,
        status: { $nin: ['Completed', 'Cancelled'] },
      },
      {
        $set: {
          assignedNurseId: null,
          status: 'Unassigned',
        },
      }
    );

    await Appointment.updateMany(
      { suggestedNurseId: nurse._id },
      { $set: { suggestedNurseId: null } }
    );

    await User.deleteOne({ _id: nurse._id });

    return res.status(200).json({
      success: true,
      message: `${nurse.name}'s nursing officer account has been removed.`,
      data: {
        deletedNurseId: nurse._id,
        unassignedAppointmentsCount: unassignedResult?.modifiedCount || 0,
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  registerUser,
  sendRegistrationOtp,
  verifyRegistrationOtp,
  loginUser,
  verifyLoginOtp,
  sendForgotPasswordOtp,
  resetPasswordWithOtp,
  getUserProfile,
  seedInitialUsers,
  generateNurseInviteCode,
  getNurseInviteCodes,
  revokeNurseInviteCode,
  getRegisteredNurses,
  toggleNurseActiveStatus,
  deleteNurseAccount,
};
