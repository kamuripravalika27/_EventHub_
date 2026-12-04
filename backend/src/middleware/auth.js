const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { AppError } = require('./errorHandler');
const userModel = require('../models/userModel');

async function extractUserFromHeader(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return null;
  }

  const decoded = jwt.verify(token, env.jwtSecret);
  const user = await userModel.findById(decoded.sub);
  return user || null;
}

async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new AppError(401, 'Authentication required. Please provide a Bearer token.'));
    }

    const user = await extractUserFromHeader(authHeader);
    if (!user) {
      return next(new AppError(401, 'Invalid or expired authentication token.'));
    }

    req.user = user;
    return next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return next(new AppError(401, 'Invalid or expired authentication token.'));
    }
    return next(err);
  }
}

async function optionalAuthenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const user = await extractUserFromHeader(authHeader);
      if (user) {
        req.user = user;
      }
    }
    return next();
  } catch (_) {
    // Public endpoint: ignore invalid optional token
    return next();
  }
}

function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          403,
          `Access denied. Required role: ${allowedRoles.join(' or ')}.`
        )
      );
    }
    return next();
  };
}

module.exports = {
  authenticate,
  optionalAuthenticate,
  requireRole,
};
