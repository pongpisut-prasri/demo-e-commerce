const fs = require('fs');
const path = require('path');
process.env.JWT_SECRET = 'test';
process.env.NODE_ENV = 'test';
process.env.DATA_ENCRYPTION_KEY = '0'.repeat(64);
const request = require('supertest');
const jwt = require('jsonwebtoken');
const { encrypt } = require('../src/utils/crypto');
jest.mock('../src/models/storeModel');
jest.mock('../src/models/userModel');
const Store = require('../src/models/storeModel');
const User = require('../src/models/userModel');
const { preAuthorize, hasAnyRole } = require('../src/middlewares/preAuthorize');
const app = require('../src/app');

// The whole access policy. A new or changed route fails this test until it is listed here.
const OPEN = ['permitAll'];
const ADMIN = ['hasRole(admin)'];
const OWNER = ['hasRole(admin)', 'isStoreOwner'];
const POLICY = {
  'authRoutes POST /register': OPEN,
  'authRoutes POST /login': OPEN,
  'authRoutes POST /google': OPEN,
  'authRoutes GET /me': ['isAuthenticated'],
  'authRoutes POST /logout': OPEN,
  'authRoutes GET /google': OPEN,
  'authRoutes GET /google/callback': OPEN,
  'authRoutes GET /facebook': OPEN,
  'authRoutes GET /facebook/callback': OPEN,
  'menuRoutes GET /menus': ['isAuthenticated'],
  'storeRoutes GET /store-types': OPEN,
  'storeRoutes GET /provinces': OPEN,
  'storeRoutes GET /provinces/:id/districts': OPEN,
  'storeRoutes GET /districts/:id/subdistricts': OPEN,
  'storeRoutes GET /stores': OPEN,
  'storeRoutes GET /stores/mine': ADMIN,
  'storeRoutes GET /stores/:id': OPEN,
  'storeRoutes POST /stores': ADMIN,
  'storeRoutes PATCH /stores/:id': OWNER,
  'storeRoutes PUT /stores/:id/profile-image': OWNER,
  'storeRoutes DELETE /stores/:id': OWNER,
};

const PROTECTED = [
  ['get', '/api/stores/mine'], ['post', '/api/stores'], ['patch', '/api/stores/1'],
  ['put', '/api/stores/1/profile-image'], ['delete', '/api/stores/1'],
];
const token = `Bearer ${jwt.sign({ data: encrypt(1) }, 'test')}`;
const call = ([method, url]) => request(app)[method](url).set('Authorization', token);

beforeEach(() => {
  jest.resetAllMocks();
  Store.findById.mockResolvedValue({ id: '1', userId: 1 });
});

test('every route in src/routes declares the expected rules first', () => {
  const found = {};
  for (const file of fs.readdirSync(path.join(__dirname, '../src/routes'))) {
    const name = path.basename(file, '.js');
    for (const { route } of require(`../src/routes/${name}`).stack.filter((l) => l.route))
      found[`${name} ${route.stack[0].method.toUpperCase()} ${route.path}`] = route.stack[0].handle.rules;
  }
  expect(found).toEqual(POLICY);
});

test.each([
  ['no such user', undefined, 401],
  ['INACTIVE admin', { status: 'INACTIVE', roles: ['admin'] }, 403],
  ['ACTIVE customer', { status: 'ACTIVE', roles: ['customer'] }, 403],
  ['ACTIVE without any role', { status: 'ACTIVE', roles: [] }, 403],
])('store management is denied: %s', async (_, user, status) => {
  User.findAuthorities.mockResolvedValue(user);
  for (const route of PROTECTED) expect([route, (await call(route)).status]).toEqual([route, status]);
  expect(User.findAuthorities).toHaveBeenCalledWith(1);
  for (const fn of [Store.findById, Store.findByOwner, Store.create, Store.update, Store.softDelete, Store.setImage])
    expect(fn).not.toHaveBeenCalled();
});

test('no token or a bad token never reaches the database', async () => {
  for (const [method, url] of [...PROTECTED, ['get', '/api/auth/me']]) {
    expect((await request(app)[method](url)).status).toBe(401);
    expect((await request(app)[method](url).set('Authorization', 'Bearer x')).status).toBe(401);
  }
  expect(User.findAuthorities).not.toHaveBeenCalled();
});

test('role claims sent by the client are ignored', async () => {
  User.findAuthorities.mockResolvedValue({ status: 'ACTIVE', roles: ['customer'] });
  const forged = `Bearer ${jwt.sign({ data: encrypt(1), roles: ['admin'] }, 'test')}`;
  const r = await request(app).post('/api/stores').set('Authorization', forged).send({ roles: ['admin'], role: 'admin' });
  expect(r.status).toBe(403);
});

test('admin who is not the owner is still denied', async () => {
  User.findAuthorities.mockResolvedValue({ status: 'ACTIVE', roles: ['admin'] });
  Store.findById.mockResolvedValue({ id: '1', userId: 2 });
  for (const route of PROTECTED.slice(2)) expect((await call(route)).status).toBe(403);
  expect(Store.softDelete).not.toHaveBeenCalled();
});

test('INACTIVE user is denied /me; public routes need no lookup', async () => {
  User.findAuthorities.mockResolvedValue({ status: 'INACTIVE', roles: ['customer'] });
  expect((await call(['get', '/api/auth/me'])).status).toBe(403);
  User.findAuthorities.mockClear();
  Store.listTypes.mockResolvedValue([]);
  expect((await call(['get', '/api/store-types'])).status).toBe(200);
  expect(User.findAuthorities).not.toHaveBeenCalled();
});

test('a failing lookup returns 500 and never grants access', async () => {
  User.findAuthorities.mockRejectedValue(new Error('db down'));
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  expect((await call(['post', '/api/stores'])).status).toBe(500);
  expect(log).toHaveBeenCalled();
  expect(Store.create).not.toHaveBeenCalled();
  log.mockRestore();
});

test('a route cannot be declared without rules; hasAnyRole needs one match', () => {
  expect(() => preAuthorize()).toThrow();
  const check = hasAnyRole('a', 'b');
  expect(check({ roles: ['b'] })).toBeUndefined();
  expect(check({ roles: ['c'] })[0]).toBe(403);
});
