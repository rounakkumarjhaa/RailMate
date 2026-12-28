export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl || req.url}`,
    code: 'NOT_FOUND',
    requestId: req.requestId,
    timestamp: new Date().toISOString(),
  });
}

export function errorHandler(logger) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, _next) => {
    const isJsonParseError = err instanceof SyntaxError && err.status === 400 && 'body' in err;
    const statusCode = isJsonParseError ? 400 : (err.statusCode || 500);
    const code = isJsonParseError ? 'INVALID_JSON' : (err.code || 'INTERNAL_ERROR');
    const message = isJsonParseError
      ? 'Invalid JSON payload'
      : statusCode >= 500 && process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message || 'Internal server error';

    if (logger && statusCode >= 500) {
      logger.error('unhandled_error', {
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl || req.url,
        error: err.message,
      });
    }

    res.status(statusCode).json({
      success: false,
      error: message,
      code,
      ...(err.details ? { details: err.details } : {}),
      requestId: req.requestId,
      timestamp: new Date().toISOString(),
    });
  };
}
