process.env.JWT_SECRET = 'test';
process.env.NODE_ENV = 'test';
process.env.DATA_ENCRYPTION_KEY = '0'.repeat(64);
const request = require('supertest');
const jwt = require('jsonwebtoken');
const { encrypt } = require('../src/utils/crypto');
jest.mock('../src/models/menuModel');
jest.mock('../src/models/userModel');
const Menu = require('../src/models/menuModel');
const User = require('../src/models/userModel');
const app = require('../src/app');

const get = (url = '/api/menus') =>
  request(app).get(url).set('Authorization', `Bearer ${jwt.sign({ data: encrypt(1) }, 'test')}`);

beforeEach(() => jest.resetAllMocks());

test('returns menus for the roles stored in the database, ignoring client-sent roles', async () => {
  User.findAuthorities.mockResolvedValue({ status: 'ACTIVE', roles: ['customer'] });
  Menu.findByRoles.mockResolvedValue([{ menuCode: 'products' }]);
  const r = await get('/api/menus?role=admin&roles=admin&userId=2');
  expect(r.status).toBe(200);
  expect(r.body).toEqual({ data: [{ menuCode: 'products' }] });
  expect(User.findAuthorities).toHaveBeenCalledWith(1);
  expect(Menu.findByRoles).toHaveBeenCalledWith(['customer']);
});

test('401 without token, 403 when INACTIVE, menus never queried', async () => {
  expect((await request(app).get('/api/menus')).status).toBe(401);
  User.findAuthorities.mockResolvedValue({ status: 'INACTIVE', roles: ['admin'] });
  expect((await get()).status).toBe(403);
  expect(Menu.findByRoles).not.toHaveBeenCalled();
});

test('500 is logged and leaks no detail', async () => {
  User.findAuthorities.mockResolvedValue({ status: 'ACTIVE', roles: ['admin'] });
  Menu.findByRoles.mockRejectedValue(new Error('secret detail'));
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const r = await get();
  expect(r.status).toBe(500);
  expect(JSON.stringify(r.body)).not.toContain('secret detail');
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});
