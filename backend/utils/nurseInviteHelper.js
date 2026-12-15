const crypto = require('crypto');
const NurseInviteCode = require('../models/NurseInviteCode');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a cryptographically random one-time nurse registration code
 * formatted as `NRS-XXXX-XX`.
 *
 * @returns {string} Formatted one-time invite code.
 */
const buildRandomNurseCode = () => {
  const randomBytes = crypto.randomBytes(6);
  let chars = '';
  for (let i = 0; i < 6; i += 1) {
    chars += CODE_ALPHABET[randomBytes[i] % CODE_ALPHABET.length];
  }
  return `NRS-${chars.slice(0, 4)}-${chars.slice(4, 6)}`;
};

/**
 * Generates and persists a unique Active `NurseInviteCode` document.
 *
 * @async
 * @param {object} params - Creation parameters.
 * @param {import('mongoose').Types.ObjectId|string} params.createdBy - Admin user ID.
 * @param {string} [params.assignedNote=''] - Optional applicant or note label.
 * @returns {Promise<import('mongoose').Document>} Persisted NurseInviteCode document.
 * @throws {Error} When a unique code cannot be allocated after 5 attempts.
 */
const createUniqueNurseInviteCode = async ({ createdBy, assignedNote = '' }) => {
  let uniqueCode = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = buildRandomNurseCode();
    const collision = await NurseInviteCode.findOne({ code: candidate }).select('_id');
    if (!collision) {
      uniqueCode = candidate;
      break;
    }
  }

  if (!uniqueCode) {
    const err = new Error('Unable to generate a unique invite code. Please retry.');
    err.statusCode = 500;
    throw err;
  }

  return NurseInviteCode.create({
    code: uniqueCode,
    assignedNote: String(assignedNote || '').trim(),
    status: 'Active',
    createdBy,
  });
};

module.exports = {
  buildRandomNurseCode,
  createUniqueNurseInviteCode,
};
