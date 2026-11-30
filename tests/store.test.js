const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.JWT_SECRET = 'test';
process.env.NODE_ENV = 'test';
process.env.DATA_ENCRYPTION_KEY = '0'.repeat(64);
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'store-upload-'));
const request = require('supertest');
const jwt = require('jsonwebtoken');
const { encrypt } = require('../src/utils/crypto');
jest.mock('../src/models/storeModel');
jest.mock('../src/models/userModel');
const User = require('../src/models/userModel');
const Store = require('../src/models/storeModel');
const app = require('../src/app');

const auth = (userId = 1) => ({ Authorization: `Bearer ${jwt.sign({ data: encrypt(userId) }, 'test')}` });
const valid = { storeName: 'ร้านกาแฟ A', storeCategory: 2, provinceId: 1, districtId: 1001, subdistrictId: 100101, zipcode: '10200' };
const post = (body, userId = 1) => request(app).post('/api/stores').set(auth(userId)).send(body);
const patch = (body, userId = 1) => request(app).patch('/api/stores/1').set(auth(userId)).send(body);
const files = () => { try { return fs.readdirSync(path.join(process.env.UPLOAD_DIR, 'stores')); } catch { return []; } };
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

beforeEach(() => {
  jest.resetAllMocks();
  Store.isValidLocation.mockResolvedValue(true);
  User.findAuthorities.mockResolvedValue({ status: 'ACTIVE', roles: ['admin'] });
});
afterAll(() => fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }));

test('create: token required, fields validated, foreign userId rejected', async () => {
  expect((await request(app).post('/api/stores').send(valid)).status).toBe(401);
  for (const k of Object.keys(valid)) expect((await post({ ...valid, [k]: undefined })).status).toBe(400);
  const bad = [{ storeName: '   ' }, { storeName: 'a'.repeat(151) }, { storeName: 'a​b' }, { storeNameEn: 'ไทย' },
    { storeCategory: 40000 }, { provinceId: '1' }, { districtId: 3000000000 }, { zipcode: '1020' }, { description: 'a\0b' }, { userId: 5 }];
  for (const x of bad) expect((await post({ ...valid, ...x })).status).toBe(400);
  expect(Store.create).not.toHaveBeenCalled();
});

test('create: normalizes names, ignores server-owned fields, uses token userId', async () => {
  Store.create.mockResolvedValue('9');
  Store.findById.mockResolvedValue({ id: '9' });
  const r = await post({ ...valid, storeName: '  My   Shop ', userId: 1, status: 'INACTIVE', storeProfileImage: 'x' });
  expect(r.status).toBe(201);
  expect(Store.create).toHaveBeenCalledWith(1, { ...valid, storeName: 'My Shop' });
});

test('create: bad location 400, inactive user 403, duplicate 409, unknown category 404, other errors 500', async () => {
  Store.isValidLocation.mockResolvedValueOnce(false);
  expect((await post(valid)).status).toBe(400);
  expect((await post(valid)).status).toBe(403);
  for (const constraint of ['uq_store_name', 'uq_store_name_en']) {
    Store.create.mockRejectedValueOnce({ code: '23505', constraint });
    expect((await post(valid)).status).toBe(409);
  }
  Store.create.mockRejectedValueOnce({ code: '23503', constraint: 'store_store_category_fkey' });
  expect((await post(valid)).status).toBe(404);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  Store.create.mockRejectedValueOnce(new Error('secret detail'));
  const r = await post(valid);
  expect(r.status).toBe(500);
  expect(JSON.stringify(r.body)).not.toContain('secret detail');
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});

test('update: owner only, location is all-or-nothing, null clears only optional fields', async () => {
  Store.findById.mockResolvedValue({ id: '1', userId: 1 });
  Store.update.mockResolvedValue(1);
  expect((await patch({ description: null })).status).toBe(200);
  expect(Store.update).toHaveBeenLastCalledWith('1', 1, { description: null });
  for (const x of [{}, { storeName: null }, { zipcode: '10200' }, { status: 'INACTIVE' }])
    expect((await patch(x)).status).toBe(400);
  expect((await patch({ description: 'x' }, 2)).status).toBe(403);
  Store.update.mockRejectedValueOnce({ code: '23505', constraint: 'uq_store_name' });
  expect((await patch({ storeName: 'taken' })).status).toBe(409);
});

test('delete: owner ok, other user 403, missing 404', async () => {
  Store.findById.mockResolvedValue({ id: '1', userId: 1 });
  expect((await request(app).delete('/api/stores/1').set(auth(2))).status).toBe(403);
  expect(Store.softDelete).not.toHaveBeenCalled();
  expect((await request(app).delete('/api/stores/1').set(auth(1))).status).toBe(204);
  Store.findById.mockResolvedValue(undefined);
  expect((await request(app).delete('/api/stores/9').set(auth(1))).status).toBe(404);
});

test('upload: checks owner, content and size; replaces the old file', async () => {
  Store.findById.mockResolvedValue({ id: '1', userId: 1 });
  const put = (buf, userId = 1) =>
    request(app).put('/api/stores/1/profile-image').set(auth(userId)).set('Content-Type', 'image/png').send(buf);
  expect((await request(app).put('/api/stores/1/profile-image').set('Content-Type', 'image/png').send(PNG)).status).toBe(401);
  expect((await put(PNG, 2)).status).toBe(403);
  expect((await put(Buffer.from('<script>alert(1)</script>'))).status).toBe(400);
  expect((await put(Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]))).status).toBe(400);
  expect(files()).toHaveLength(0);

  Store.setImage.mockResolvedValueOnce({ old: null });
  expect((await put(PNG)).status).toBe(200);
  const url = Store.setImage.mock.calls[0][2];
  expect(url).toMatch(/^\/uploads\/stores\/[0-9a-f-]{36}\.png$/);
  const served = await request(app).get(url);
  expect(served.status).toBe(200);
  expect(served.headers['x-content-type-options']).toBe('nosniff');

  Store.setImage.mockResolvedValueOnce({ old: url });
  await put(PNG);
  expect(files()).toHaveLength(1);

  // store vanished or DB failed: the new file must not be left behind
  Store.setImage.mockResolvedValueOnce(undefined);
  expect((await put(PNG)).status).toBe(404);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  Store.setImage.mockRejectedValueOnce(new Error('db down'));
  expect((await put(PNG)).status).toBe(500);
  log.mockRestore();
  expect(files()).toHaveLength(1);
});

test('read: list query, detail, mine, location lists', async () => {
  Store.list.mockResolvedValue({ rows: [], total: 0 });
  expect((await request(app).get('/api/stores?page=2&limit=5&q=a&storeCategory=2&provinceId=1')).status).toBe(200);
  expect(Store.list.mock.calls[0][0]).toMatchObject({ limit: 5, offset: 5, q: 'a', storeCategory: 2, provinceId: 1 });
  for (const q of ['limit=1000', 'provinceId=abc', 'q=a&q=b', 'q=%00'])
    expect((await request(app).get(`/api/stores?${q}`)).status).toBe(400);
  expect((await request(app).get('/api/stores/abc')).status).toBe(400);
  expect((await request(app).get('/api/stores/1')).status).toBe(404);
  expect((await request(app).get('/api/stores/mine')).status).toBe(401);
  Store.findByOwner.mockResolvedValue([]);
  await request(app).get('/api/stores/mine').set(auth(7));
  expect(Store.findByOwner).toHaveBeenCalledWith(7);
  Store.listDistricts.mockResolvedValue([]);
  expect((await request(app).get('/api/provinces/1/districts')).status).toBe(200);
  for (const u of ['/api/provinces/x/districts', '/api/districts/9999999999/subdistricts'])
    expect((await request(app).get(u)).status).toBe(400);
});
