const jwt = require('jsonwebtoken');
const { fail } = require('./errors');
const { decrypt } = require('../utils/crypto');

// Identity comes only from the verified token, never from the request body.
module.exports = (req, res, next) => {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  try {
    req.userId = Number(decrypt(jwt.verify(m?.[1] ?? '', process.env.JWT_SECRET).data));
    next();
  } catch {
    fail(res, 401, 'token ไม่ถูกต้องหรือหมดอายุ');
  }
};
