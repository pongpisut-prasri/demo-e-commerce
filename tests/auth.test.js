process.env.JWT_SECRET = 'test';
process.env.NODE_ENV = 'test';
process.env.DATA_ENCRYPTION_KEY = '0'.repeat(64);
const request = require('supertest');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { encrypt, decrypt } = require('../src/utils/crypto');
jest.mock('../src/models/userModel');
const mockVerify = jest.fn();
jest.mock('google-auth-library', () => ({ OAuth2Client: jest.fn(() => ({ verifyIdToken: mockVerify })) }));
const User = require('../src/models/userModel');
const app = require('../src/app');

beforeEach(() => jest.resetAllMocks());

test('register creates user and returns token', async () => {
  User.findByEmail.mockResolvedValue(undefined);
  User.create.mockResolvedValue({ id: 1, email: 'a@b.com', name: null });
  const r = await request(app).post('/api/auth/register').send({ email: 'A@b.com', password: 'password1' });
  expect(r.status).toBe(201);
  expect(r.body.token).toBeTruthy();
  expect(User.create.mock.calls[0][0].passwordHash).not.toBe('password1');
});

test('token payload is encrypted, old plaintext tokens rejected', async () => {
  User.findByEmail.mockResolvedValue(undefined);
  User.create.mockResolvedValue({ id: 42, email: 'a@b.com', name: null });
  const r = await request(app).post('/api/auth/register').send({ email: 'a@b.com', password: 'password1' });
  const p = jwt.decode(r.body.token);
  expect(p.userId).toBeUndefined();
  expect(decrypt(p.data)).toBe('42');
  expect(encrypt(42)).not.toBe(encrypt(42)); // random IV
  const parts = p.data.split('.');
  parts[2] = 'AAAA';
  expect(() => decrypt(parts.join('.'))).toThrow(); // tampering detected

  const old = jwt.sign({ userId: 42 }, 'test');
  expect((await request(app).get('/api/stores/mine').set('Authorization', `Bearer ${old}`)).status).toBe(401);
});

test('register rejects weak password and duplicate email', async () => {
  expect((await request(app).post('/api/auth/register').send({ email: 'a@b.com', password: '123' })).status).toBe(400);
  User.findByEmail.mockResolvedValue({ id: 1 });
  expect((await request(app).post('/api/auth/register').send({ email: 'a@b.com', password: 'password1' })).status).toBe(409);
});

test.each(['register', 'login'])('%s requires email/password and accepts English only', async (route) => {
  const email = 'a@b.com';
  const password = 'password1';
  const bad = [
    {},
    { password },
    { email },
    { email: '', password },
    { email, password: '' },
    { email, password: '        ' },
    { email: 123, password },
    { email: 'ทดสอบ@b.com', password },
    { email: 'a@ไทย.com', password },
    { email: 'a @b.com', password },
    { email, password: 'รหัสผ่านยาวๆ' },
    { email, password: 'password1ก' },
    { email, password: 'password😀' },
  ];
  for (const body of bad) {
    const r = await request(app).post(`/api/auth/${route}`).send(body);
    expect([body, r.status]).toEqual([body, 400]);
  }
  expect(User.findByEmail).not.toHaveBeenCalled();
});

test('login success and wrong password', async () => {
  User.findByEmail.mockResolvedValue({ id: 1, email: 'a@b.com', password_hash: await bcrypt.hash('password1', 4) });
  expect((await request(app).post('/api/auth/login').send({ email: 'a@b.com', password: 'password1' })).status).toBe(200);
  expect((await request(app).post('/api/auth/login').send({ email: 'a@b.com', password: 'nope' })).status).toBe(401);
});

test('login unknown email and google-only account -> 401', async () => {
  User.findByEmail.mockResolvedValue(undefined);
  expect((await request(app).post('/api/auth/login').send({ email: 'x@b.com', password: 'password1' })).status).toBe(401);
  User.findByEmail.mockResolvedValue({ id: 2, password_hash: null });
  expect((await request(app).post('/api/auth/login').send({ email: 'x@b.com', password: 'password1' })).status).toBe(401);
});

test('google: new user registered, existing user logs in, bad token 401', async () => {
  mockVerify.mockResolvedValue({ getPayload: () => ({ sub: 'g1', email: 'g@b.com', email_verified: true, name: 'G' }) });
  User.findByGoogleId.mockResolvedValue(undefined);
  User.findByEmail.mockResolvedValue(undefined);
  User.create.mockResolvedValue({ id: 3, email: 'g@b.com', name: 'G' });
  expect((await request(app).post('/api/auth/google').send({ idToken: 't' })).status).toBe(200);
  expect(User.create).toHaveBeenCalledTimes(1);

  User.findByGoogleId.mockResolvedValue({ id: 3, email: 'g@b.com' });
  expect((await request(app).post('/api/auth/google').send({ idToken: 't' })).status).toBe(200);
  expect(User.create).toHaveBeenCalledTimes(1);

  mockVerify.mockRejectedValue(new Error('bad'));
  expect((await request(app).post('/api/auth/google').send({ idToken: 't' })).status).toBe(401);
});

test('google: email already registered with password -> 409', async () => {
  mockVerify.mockResolvedValue({ getPayload: () => ({ sub: 'g1', email: 'a@b.com', email_verified: true }) });
  User.findByGoogleId.mockResolvedValue(undefined);
  User.findByEmail.mockResolvedValue({ id: 1 });
  expect((await request(app).post('/api/auth/google').send({ idToken: 't' })).status).toBe(409);
});

test('register rejects invalid name and over-long email', async () => {
  const base = { email: 'a@b.com', password: 'password1' };
  const bad = [
    { name: 'a'.repeat(256) },
    { name: 12345 },
    { name: { a: 1 } },
    { name: '   ' },
    { name: 'a\u0000b' },
    { email: `${'a'.repeat(250)}@b.com` },
  ];
  for (const patch of bad) {
    const r = await request(app).post('/api/auth/register').send({ ...base, ...patch });
    expect([patch, r.status]).toEqual([patch, 400]);
  }
  expect(User.create).not.toHaveBeenCalled();
});

test('register accepts 255-char limits, trims name, treats empty name as null', async () => {
  User.create.mockResolvedValue({ id: 1, email: 'a@b.com', name: null });
  const email = `${'a'.repeat(249)}@b.com`;
  for (const [name, saved] of [[` ${'ก'.repeat(255)} `, 'ก'.repeat(255)], ['', null], [null, null]]) {
    const r = await request(app).post('/api/auth/register').send({ email, password: 'password1', name });
    expect(r.status).toBe(201);
    expect(User.create.mock.lastCall[0].name).toBe(saved);
  }
});
