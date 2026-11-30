// Error shape follows api-agent rules: { status, httpCode, description } (+ message for the frontend)
const NAMES = { 400: 'BAD_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 429: 'TOO_MANY_REQUESTS',500: 'INTERNAL_ERROR' };
exports.fail = (res, httpCode, description) =>
  res.status(httpCode).json({ status: NAMES[httpCode], httpCode, description, message: description });

// Exception log: never log req.body (passwords/tokens).
exports.logError = (req, err) =>
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} user=${req.userId ?? '-'}\n${err?.stack || err}`);

// Last-resort handler: bad JSON -> 400, anything else -> logged 500.
exports.errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return exports.fail(res, 400, 'request body ไม่ถูกต้อง');
  exports.logError(req, err);
  exports.fail(res, 500, 'เกิดข้อผิดพลาดภายในระบบ');
};
