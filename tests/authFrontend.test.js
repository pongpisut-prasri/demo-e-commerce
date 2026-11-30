process.env.JWT_SECRET = 'test';
process.env.NODE_ENV = 'test';
process.env.DATA_ENCRYPTION_KEY = '0'.repeat(64);
process.env.FRONTEND_ORIGINS = 'http://localhost:5500';
process.env.FACEBOOK_APP_ID = 'fb';
process.env.FACEBOOK_REDIRECT_URI = 'http://localhost:3000/api/auth/facebook/callback';
process.env.FACEBOOK_APP_SECRET = 'fbs';
process.env.GOOGLE_CLIENT_ID = 'g';
process.env.GOOGLE_CLIENT_SECRET = 'gs';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3000/api/auth/google/callback';
const request = require('supertest');
const jwt = require('jsonwebtoken');
jest.mock('../src/models/userModel');
const mockG = { generateAuthUrl: jest.fn(), getToken: jest.fn(), verifyIdToken: jest.fn() };
jest.mock('google-auth-library', () => ({ OAuth2Client: jest.fn(() => mockG) }));
const User = require('../src/models/userModel');
const { issue } = require('../src/utils/session');
const app = require('../src/app');

const FRONT = 'http://localhost:5500/index.html#login';
const stateFor = (r = FRONT) => jwt.sign({ r }, 'test', { expiresIn: '10m', audience: 'oauth-state' });

beforeEach(() => {
  jest.resetAllMocks();
  require('google-auth-library').OAuth2Client.mockImplementation(() => mockG);
});

test('errors carry message for the frontend', async () => {
  const r = await request(app).post('/api/auth/login').send({});
  expect(r.status).toBe(400);
  expect(r.body.message).toBe(r.body.description);
});

test('register returns user with role and provider', async () => {
  User.findByEmail.mockResolvedValue(undefined);
  User.create.mockResolvedValue({ id: 1, email: 'a@b.com', name: 'A', roles: ['customer'] });
  const r = await request(app).post('/api/auth/register').send({ email: 'a@b.com', password: 'password1', name: 'A' });
  expect(r.body.user).toEqual({ id: 1, email: 'a@b.com', name: 'A', role: 'customer', roles: ['customer'], provider: 'email' });
});

test('multiple roles including admin -> role admin', async () => {
  const { user } = issue({ id: 1, email: 'a@b.com', name: 'A', roles: ['customer', 'admin'] });
  expect(user.role).toBe('admin');
  expect(user.roles).toEqual(['customer', 'admin']);
});

test('me: valid token returns user, missing token 401', async () => {
  User.findAuthorities.mockResolvedValue({ status: 'ACTIVE', roles: ['admin'] });
  User.findById.mockResolvedValue({ id: 7, email: 'a@b.com', name: 'A', google_id: 'g', roles: ['admin'] });
  const { token } = issue({ id: 7, email: 'a@b.com' });
  const r = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ id: 7, role: 'admin', provider: 'google' });
  expect(User.findById).toHaveBeenCalledWith(7);
  expect((await request(app).get('/api/auth/me')).status).toBe(401);
});

test('logout returns 204', async () => {
  expect((await request(app).post('/api/auth/logout')).status).toBe(204);
});

test('CORS only for allowed origin', async () => {
  const ok = await request(app).options('/api/auth/login').set('Origin', 'http://localhost:5500');
  expect(ok.status).toBe(204);
  expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:5500');
  const bad = await request(app).post('/api/auth/logout').set('Origin', 'http://evil.com');
  expect(bad.headers['access-control-allow-origin']).toBeUndefined();
});

test('oauth start: rejects redirect outside allowlist, redirects to provider otherwise', async () => {
  expect((await request(app).get('/api/auth/google?redirect=http://evil.com/x')).status).toBe(400);
  expect((await request(app).get('/api/auth/google')).status).toBe(400);
  mockG.generateAuthUrl.mockReturnValue('https://accounts.google.com/auth');
  const g = await request(app).get('/api/auth/google').query({ redirect: FRONT });
  expect(g.status).toBe(302);
  expect(g.headers.location).toBe('https://accounts.google.com/auth');
  expect(jwt.verify(mockG.generateAuthUrl.mock.calls[0][0].state, 'test', { audience: 'oauth-state' }).r).toBe(FRONT);
  const f = await request(app).get('/api/auth/facebook').query({ redirect: FRONT });
  expect(f.status).toBe(302);
  expect(f.headers.location).toMatch(/^https:\/\/www\.facebook\.com\/.+dialog\/oauth\?.*client_id=fb/);
});

test('google callback: new user -> redirect back with token', async () => {
  mockG.getToken.mockResolvedValue({ tokens: { id_token: 'x' } });
  mockG.verifyIdToken.mockResolvedValue({ getPayload: () => ({ sub: 'g1', email: 'G@b.com', email_verified: true, name: 'G' }) });
  User.findByGoogleId.mockResolvedValue(undefined);
  User.findByEmail.mockResolvedValue(undefined);
  User.create.mockResolvedValue({ id: 3, email: 'g@b.com', name: 'G', google_id: 'g1', roles: ['customer'] });
  const r = await request(app).get('/api/auth/google/callback').query({ code: 'c', state: stateFor() });
  expect(r.status).toBe(302);
  expect(r.headers.location.startsWith(`${FRONT}?token=`)).toBe(true);
  expect(User.create).toHaveBeenCalledWith({ email: 'g@b.com', name: 'G', googleId: 'g1' });
});

test('google callback: email taken by password account -> redirect with error, no token', async () => {
  mockG.getToken.mockResolvedValue({ tokens: { id_token: 'x' } });
  mockG.verifyIdToken.mockResolvedValue({ getPayload: () => ({ sub: 'g1', email: 'g@b.com', email_verified: true }) });
  User.findByGoogleId.mockResolvedValue(undefined);
  User.findByEmail.mockResolvedValue({ id: 1 });
  const r = await request(app).get('/api/auth/google/callback').query({ code: 'c', state: stateFor() });
  expect(r.headers.location).toMatch(/\?error=/);
  expect(User.create).not.toHaveBeenCalled();
});

test('callback: bad state 400, user denied -> redirect with error', async () => {
  expect((await request(app).get('/api/auth/google/callback').query({ code: 'c', state: 'bad' })).status).toBe(400);
  mockG.getToken.mockRejectedValue(new Error('denied'));
  const r = await request(app).get('/api/auth/google/callback').query({ state: stateFor() });
  expect(r.headers.location).toMatch(/\?error=/);
});

test('facebook callback: existing user logs in; missing email -> error', async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ json: async () => ({ access_token: 'at' }) })
    .mockResolvedValueOnce({ json: async () => ({ id: 'f1', name: 'F', email: 'f@b.com' }) });
  User.findByFacebookId.mockResolvedValue({ id: 9, email: 'f@b.com', name: 'F', facebook_id: 'f1', roles: ['customer'] });
  const ok = await request(app).get('/api/auth/facebook/callback').query({ code: 'c', state: stateFor() });
  expect(ok.headers.location.startsWith(`${FRONT}?token=`)).toBe(true);
  expect(User.findByFacebookId).toHaveBeenCalledWith('f1');

  global.fetch = jest.fn()
    .mockResolvedValueOnce({ json: async () => ({ access_token: 'at' }) })
    .mockResolvedValueOnce({ json: async () => ({ id: 'f2', name: 'F' }) });
  const noMail = await request(app).get('/api/auth/facebook/callback').query({ code: 'c', state: stateFor() });
  expect(noMail.headers.location).toMatch(/\?error=/);
});

test.each([
  ['google', 'GOOGLE_CLIENT_ID'],
  ['facebook', 'FACEBOOK_APP_ID'],
  ['facebook', 'FACEBOOK_APP_SECRET'],
  ['facebook', 'FACEBOOK_REDIRECT_URI'],
])('oauth start: %s without %s -> back to frontend with error, logged', async (provider, key) => {
  const saved = process.env[key];
  delete process.env[key];
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const r = await request(app).get(`/api/auth/${provider}`).query({ redirect: FRONT });
  process.env[key] = saved;
  expect(r.headers.location.startsWith(`${FRONT}?error=`)).toBe(true);
  expect(log.mock.calls[0][0]).toContain(key);
  log.mockRestore();
});

// Keep last: it uses up the rate-limit quota for this file.
test('rate limit responds 429 in the standard JSON error shape', async () => {
  let r;
  for (let i = 0; i <= 1000; i++) {
    r = await request(app).post('/api/auth/logout');
    if (r.status === 429) break;
  }
  expect(r.status).toBe(429);
  expect(r.body).toMatchObject({ status: 'TOO_MANY_REQUESTS', httpCode: 429 });
  expect(r.body.message).toBe(r.body.description);
}, 30000);
