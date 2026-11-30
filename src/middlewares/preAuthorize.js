// Declarative route authorization, like Spring's @PreAuthorize. Every route must declare its rules:
//   router.post('/stores', preAuthorize(hasRole('admin')), handler)
const authenticate = require('./auth');
const { fail } = require('./errors');
const User = require('../models/userModel');
const Store = require('../models/storeModel');

const ID_RE = /^[1-9]\d{0,17}$/;

// A rule returns nothing to allow, or [httpCode, description] to deny. `label` is checked by the route policy test.
const rule = (label, check) => Object.assign(check, { label });

const permitAll = rule('permitAll', () => {});
// The login + ACTIVE check itself runs for every rule except permitAll, so this one adds nothing.
const isAuthenticated = rule('isAuthenticated', () => {});

const hasAnyRole = (...roles) => rule(`hasAnyRole(${roles})`, (req) =>
  roles.some((r) => req.roles.includes(r)) ? undefined : [403, 'ไม่มีสิทธิ์เข้าถึง']);
const hasRole = (role) => Object.assign(hasAnyRole(role), { label: `hasRole(${role})` });

// Owner of the store in :id. Leaves it on req.store for the handler.
const isStoreOwner = rule('isStoreOwner', async (req) => {
  if (!ID_RE.test(req.params.id)) return [400, 'id ไม่ถูกต้อง'];
  const store = await Store.findById(req.params.id);
  if (!store) return [404, 'ไม่พบร้านค้า'];
  if (String(store.userId) !== String(req.userId)) return [403, 'ไม่สามารถเข้าถึงข้อมูลผู้อื่นได้'];
  req.store = store;
});

// All rules must pass, in order. Errors go to the app error handler (logged, 500): access is never granted on failure.
const preAuthorize = (...rules) => {
  if (!rules.length) throw new Error('preAuthorize needs at least one rule');
  const open = rules.every((r) => r === permitAll);
  const middleware = async (req, res, next) => {
    if (open) return next();
    let verified = false;
    authenticate(req, res, () => { verified = true; }); // JWT -> req.userId, or responds 401
    if (!verified) return;
    // Roles and status come from the database on each request, never from the token or the client.
    const user = await User.findAuthorities(req.userId);
    if (!user) return fail(res, 401, 'ไม่พบผู้ใช้');
    if (user.status !== 'ACTIVE') return fail(res, 403, 'บัญชีผู้ใช้ถูกปิดการใช้งาน');
    req.roles = user.roles;
    for (const check of rules) {
      const denied = await check(req);
      if (denied) return fail(res, ...denied);
    }
    next();
  };
  middleware.rules = rules.map((r) => r.label);
  return middleware;
};

module.exports = { preAuthorize, permitAll, isAuthenticated, hasRole, hasAnyRole, isStoreOwner };
