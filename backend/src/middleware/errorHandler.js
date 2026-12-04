class AppError extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
  }
}

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, req, res, _next) {
  // Handle malformed JSON bodies
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: 'Invalid JSON payload.',
    });
  }

  // Handle PostgreSQL constraint errors gracefully
  if (err.code === '23505') {
    return res.status(409).json({
      success: false,
      error: 'Duplicate resource conflict.',
      details: err.detail || null,
    });
  }

  if (err.code === '22P02') {
    return res.status(400).json({
      success: false,
      error: 'Invalid identifier format.',
    });
  }

  if (err.code === '23503') {
    return res.status(400).json({
      success: false,
      error: 'Referenced resource does not exist.',
    });
  }

  const statusCode = err.statusCode || 500;
  const response = {
    success: false,
    error: statusCode >= 500 && !err.isOperational
      ? 'Internal server error.'
      : err.message,
  };

  if (err.details) {
    response.details = err.details;
  }

  if (statusCode >= 500) {
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
  }

  return res.status(statusCode).json(response);
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler,
};
