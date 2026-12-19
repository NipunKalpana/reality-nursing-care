const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_REGEX = /^0\d{9}$/;
const USER_ROLES = ['Admin', 'Nurse', 'Patient'];
const BCRYPT_SALT_ROUNDS = 12;

/**
 * Mongoose Schema representing platform users across clinical and patient roles.
 * Enforces email format validation, role-based nursing registration requirements,
 * and automatic bcrypt password hashing prior to persistence.
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters long'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [EMAIL_REGEX, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters long'],
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: 'Role must be one of: Admin, Nurse, Patient',
      },
      default: 'Patient',
      required: [true, 'User role is required'],
    },
    registrationNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [50, 'Registration number cannot exceed 50 characters'],
      required: [
        function () {
          return this.role === 'Nurse';
        },
        'Nursing registration number is required when role is Nurse',
      ],
    },
    currentRegion: {
      type: String,
      trim: true,
      maxlength: [100, 'Region name cannot exceed 100 characters'],
      default: '',
    },
    mobileNumber: {
      type: String,
      trim: true,
      validate: {
        validator: (value) => !value || PHONE_REGEX.test(value),
        message: 'Please provide a valid 10-digit Sri Lankan mobile number starting with 0',
      },
      default: '',
    },
    homeAddress: {
      type: String,
      trim: true,
      maxlength: [300, 'Home address cannot exceed 300 characters'],
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    mustResetPassword: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

/**
 * Normalizes optional nurse-only fields prior to validation.
 */
userSchema.pre('validate', function () {
  if (this.role !== 'Nurse' && (!this.registrationNumber || !this.registrationNumber.trim())) {
    this.registrationNumber = undefined;
  }
});

/**
 * Hashes the user password using bcryptjs with 12 salt rounds before saving
 * whenever the password field has been created or modified.
 */
userSchema.pre('save', async function () {
  if (!this.isModified('password')) {
    return;
  }

  const salt = await bcrypt.genSalt(BCRYPT_SALT_ROUNDS);
  this.password = await bcrypt.hash(this.password, salt);
});

/**
 * Compares a plaintext password candidate against the stored bcrypt hash.
 *
 * @async
 * @method matchPassword
 * @param {string} enteredPassword - Plaintext password supplied during authentication.
 * @returns {Promise<boolean>} True if the password matches the stored hash.
 */
userSchema.methods.matchPassword = async function (enteredPassword) {
  if (!enteredPassword || !this.password) {
    return false;
  }
  return bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model('User', userSchema);

module.exports = User;
module.exports.USER_ROLES = USER_ROLES;
module.exports.EMAIL_REGEX = EMAIL_REGEX;
