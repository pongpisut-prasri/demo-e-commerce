const bcrypt = require('bcrypt');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/userModel');
const { fail, logError } = require('../middlewares/errors');
const { issue, publicUser } = require('../utils/session');

const googleClient = new OAuth2Client();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Printable ASCII only (English letters, digits, symbols). Email allows no spaces; password does.
const EMAIL_CHARS_RE = /^[\x21-\x7E]+$/;
const PASSWORD_CHARS_RE = /^[\x20-\x7E]+$/;
// Dummy hash so login takes the same time whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync('dummy', 10);

// Returns an error message, or undefined when both fields are present and English-only.
const credentialError = (email, password) => {
  if (typeof email !== 'string' || !email.trim()) return 'ต้องระบุ email';
  if (typeof password !== 'string' || !password.trim()) return 'ต้องระบุ password';
  if (!EMAIL_CHARS_RE.test(email)) return 'email ต้องเป็นภาษาอังกฤษเท่านั้น และห้ามมีช่องว่าง';
  if (!PASSWORD_CHARS_RE.test(password)) return 'password ต้องเป็นภาษาอังกฤษ ตัวเลข หรือสัญลักษณ์เท่านั้น';
};

exports.register = async (req, res) => {
  const { email, password, name } = req.body || {};
  const invalid = credentialError(email, password);
  if (invalid) return fail(res, 400, invalid);
  if (!EMAIL_RE.test(email)) return fail(res, 400, 'email ไม่ถูกต้อง');
  if (email.length > 255) return fail(res, 400, 'email ต้องยาวไม่เกิน 255 ตัวอักษร'); // users.email VARCHAR(255)
  if (password.length < 8 || password.length > 72)
    return fail(res, 400, 'password ต้องยาว 8-72 ตัวอักษร'); // bcrypt ignores bytes past 72
  // name is optional (omitted, null or ""). Postgres rejects NUL and counts code points, hence the spread.
  const hasName = name !== undefined && name !== null && name !== '';
  if (hasName && (typeof name !== 'string' || !name.trim() || name.includes('\0') || [...name.trim()].length > 255))
    return fail(res, 400, 'name ต้องเป็นข้อความที่ไม่ว่าง และยาวไม่เกิน 255 ตัวอักษร');
  try {
    const e = email.toLowerCase();
    if (await User.findByEmail(e)) return fail(res, 409, 'email นี้ถูกใช้งานแล้ว');
    const user = await User.create({ email: e, name: hasName ? name.trim() : null, passwordHash: await bcrypt.hash(password, 10) });
    res.status(201).json(issue(user));
  } catch (err) {
    if (err.code === '23505') return fail(res, 409, 'email นี้ถูกใช้งานแล้ว'); // race on unique index
    logError(req, err);
    fail(res, 500, 'เกิดข้อผิดพลาดภายในระบบ');
  }
};

exports.login = async (req, res) => {
  const { email, password } = req.body || {};
  const invalid = credentialError(email, password);
  if (invalid) return fail(res, 400, invalid);
  try {
    const user = await User.findByEmail(email.toLowerCase());
    const ok = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
    if (!user || !user.password_hash || !ok) return fail(res, 401, 'email หรือ password ไม่ถูกต้อง');
    res.json(issue(user));
  } catch (err) {
    logError(req, err);
    fail(res, 500, 'เกิดข้อผิดพลาดภายในระบบ');
  }
};

// Register + login in one: frontend sends the Google ID token ("credential"); we verify it server-side.
exports.google = async (req, res) => {
  const { idToken } = req.body || {};
  if (typeof idToken !== 'string') return fail(res, 400, 'ต้องระบุ idToken');
  let p;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: process.env.GOOGLE_CLIENT_ID });
    p = ticket.getPayload();
  } catch {
    return fail(res, 401, 'Google token ไม่ถูกต้อง');
  }
  if (!p.email || !p.email_verified) return fail(res, 401, 'Google email ยังไม่ได้ยืนยัน');
  try {
    const email = p.email.toLowerCase();
    let user = await User.findByGoogleId(p.sub);
    if (!user) {
      // Don't auto-link to an existing password account: that email was never verified, so linking enables takeover.
      if (await User.findByEmail(email)) return fail(res, 409, 'email นี้ถูกสมัครด้วยรหัสผ่านแล้ว กรุณา login ด้วย password');
      user = await User.create({ email, name: p.name || null, googleId: p.sub });
    }
    res.json(issue(user));
  } catch (err) {
    logError(req, err);
    fail(res, 500, 'เกิดข้อผิดพลาดภายในระบบ');
  }
};

exports.me = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return fail(res, 401, 'ไม่พบผู้ใช้');
    res.json(publicUser(user));
  } catch (err) {
    logError(req, err);
    fail(res, 500, 'เกิดข้อผิดพลาดภายในระบบ');
  }
};

exports.logout = (req, res) => res.status(204).end();
