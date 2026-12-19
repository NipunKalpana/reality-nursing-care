const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');

/**
 * Creates an Error instance with an explicit HTTP status code for centralized error handling.
 *
 * @param {string} message - Human-readable error description.
 * @param {number} statusCode - HTTP status code.
 * @returns {Error & { statusCode: number }} Configured error object.
 */
const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Authentication middleware that verifies the JWT Bearer token from the
 * `Authorization` header, ensures the database is reachable, and attaches
 * the authenticated active user document (excluding password) to `req.user`.
 *
 * @async
 * @function protect
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} _res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<void>}
 */
const protect = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(createHttpError('Not authorized: Bearer token is missing', 401));
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return next(createHttpError('Not authorized: Token value is empty', 401));
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      return next(createHttpError('Server authentication configuration error', 500));
    }

    const decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });

    if (mongoose.connection.readyState !== 1) {
      return next(
        createHttpError('Database connection is currently unavailable', 503)
      );
    }

    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return next(createHttpError('Not authorized: User account no longer exists', 401));
    }

    if (!user.isActive) {
      return next(
        createHttpError('Account is deactivated. Please contact system administration', 403)
      );
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(createHttpError('Session expired. Please log in again', 401));
    }
    if (error.name === 'JsonWebTokenError') {
      return next(createHttpError('Not authorized: Invalid authentication token', 401));
    }
    return next(error);
  }
};

/**
 * Role-Based Access Control (RBAC) middleware factory restricting route access
 * to authenticated users possessing one of the permitted roles.
 *
 * @function authorizeRoles
 * @param {...string} roles - Permitted roles (e.g., 'Admin', 'Nurse', 'Patient').
 * @returns {import('express').RequestHandler} Express middleware enforcing role authorization.
 */
const authorizeRoles = (...roles) => {
  return (req, _res, next) => {
    if (!req.user) {
      return next(createHttpError('Not authorized: Authentication required', 401));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        createHttpError(
          `Access denied: Role '${req.user.role}' is not permitted to access this resource`,
          403
        )
      );
    }

    return next();
  };
};

module.exports = {
  protect,
  authorizeRoles,
};
