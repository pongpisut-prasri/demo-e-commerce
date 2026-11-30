const db = require('../config/db');

const SELECT = `SELECT u.id, u.email, u.name, u.password_hash, u.google_id, u.facebook_id,
  COALESCE(array_agg(ur.role_code) FILTER (WHERE ur.role_code IS NOT NULL), '{}') AS roles
  FROM users u LEFT JOIN user_role ur ON ur.user_id = u.id`;

const one = async (where, value) =>
  (await db.query(`${SELECT} WHERE ${where} = $1 GROUP BY u.id`, [value])).rows[0];

// Used by preAuthorize on every protected request: only what the access decision needs.
exports.findAuthorities = async (id) =>
  (await db.query(
    `SELECT u.status, COALESCE(array_agg(ur.role_code) FILTER (WHERE ur.role_code IS NOT NULL), '{}') AS roles
     FROM users u LEFT JOIN user_role ur ON ur.user_id = u.id
     WHERE u.id = $1 GROUP BY u.id`,
    [id]
  )).rows[0];

exports.findById = (id) => one('u.id', id);
exports.findByEmail = (email) => one('u.email', email);
exports.findByGoogleId = (googleId) => one('u.google_id', googleId);
exports.findByFacebookId = (facebookId) => one('u.facebook_id', facebookId);

exports.create = async ({ email, name, passwordHash = null, googleId = null, facebookId = null }) =>
  (await db.query(
    `WITH u AS (
       INSERT INTO users (email, name, password_hash, google_id, facebook_id) VALUES ($1,$2,$3,$4,$5)
       RETURNING id, email, name, password_hash, google_id, facebook_id),
     r AS (INSERT INTO user_role (user_id, role_code) SELECT id, 'customer' FROM u)
     SELECT u.*, ARRAY['customer'] AS roles FROM u`,
    [email, name, passwordHash, googleId, facebookId]
  )).rows[0];
