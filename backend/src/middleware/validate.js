const { AppError } = require('./errorHandler');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidUUID(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

function assertUUIDParam(paramName = 'id') {
  return (req, _res, next) => {
    const val = req.params[paramName];
    if (!isValidUUID(val)) {
      return next(new AppError(400, `Invalid UUID format for parameter '${paramName}'.`));
    }
    return next();
  };
}

function isValidEmail(email) {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim());
}

module.exports = {
  isValidUUID,
  assertUUIDParam,
  isValidEmail,
};
