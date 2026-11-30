const crypto = require('crypto');

// Key is read per call so tests/env can set it before first use. Must be 32 bytes as 64 hex chars.
const key = () => Buffer.from(process.env.DATA_ENCRYPTION_KEY || '', 'hex');

// AES-256-GCM with a fresh random IV each time. Output: base64url(iv).base64url(tag).base64url(ciphertext)
exports.encrypt = (text) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
};

// Throws if the input is malformed or was tampered with (GCM auth tag mismatch).
exports.decrypt = (payload) => {
  const [iv, tag, data] = String(payload).split('.').map((s) => Buffer.from(s, 'base64url'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString('utf8');
};
