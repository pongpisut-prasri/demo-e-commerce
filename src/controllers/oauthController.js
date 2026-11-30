const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/userModel');
const { issue } = require('../utils/session');
const { fail, logError } = require('../middlewares/errors');

const AUD = 'oauth-state';
const FB = 'v19.0';
const allowed = (r) => {
  try { return (process.env.FRONTEND_ORIGINS || '').split(',').includes(new URL(r).origin); } catch { return false; }
};
const back = (res, r, params) => res.redirect(`${r}?${new URLSearchParams(params)}`);

const google = () => new OAuth2Client(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.GOOGLE_REDIRECT_URI);

const providers = {
  google: {
    env: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'],
    idField: 'googleId',
    find: (id) => User.findByGoogleId(id),
    url: (state) => google().generateAuthUrl({ scope: ['openid', 'email', 'profile'], state }),
    profile: async (code) => {
      const c = google();
      const { tokens } = await c.getToken(code);
      const p = (await c.verifyIdToken({ idToken: tokens.id_token, audience: process.env.GOOGLE_CLIENT_ID })).getPayload();
      if (!p.email || !p.email_verified) throw new Error('email not verified');
      return { id: p.sub, email: p.email.toLowerCase(), name: p.name || null };
    },
  },
  facebook: {
    env: ['FACEBOOK_APP_ID', 'FACEBOOK_APP_SECRET', 'FACEBOOK_REDIRECT_URI'],
    idField: 'facebookId',
    find: (id) => User.findByFacebookId(id),
    url: (state) => `https://www.facebook.com/${FB}/dialog/oauth?${new URLSearchParams({
      client_id: process.env.FACEBOOK_APP_ID, redirect_uri: process.env.FACEBOOK_REDIRECT_URI, state, scope: 'email',
    })}`,
    profile: async (code) => {
      const t = await (await fetch(`https://graph.facebook.com/${FB}/oauth/access_token?${new URLSearchParams({
        client_id: process.env.FACEBOOK_APP_ID, client_secret: process.env.FACEBOOK_APP_SECRET,
        redirect_uri: process.env.FACEBOOK_REDIRECT_URI, code,
      })}`)).json();
      const p = await (await fetch(`https://graph.facebook.com/${FB}/me?${new URLSearchParams({
        fields: 'id,name,email', access_token: t.access_token,
      })}`)).json();
      if (!t.access_token || !p.id || !p.email) throw new Error('facebook profile incomplete');
      return { id: p.id, email: p.email.toLowerCase(), name: p.name || null };
    },
  },
};

exports.start = (name) => (req, res) => {
  const r = String(req.query.redirect || '');
  if (!allowed(r)) return fail(res, 400, 'redirect ไม่ได้รับอนุญาต');
  const missing = providers[name].env.filter((k) => !process.env[k]);
  if (missing.length) {
    logError(req, new Error(`OAuth ${name} not configured: missing ${missing.join(', ')}`));
    return back(res, r, { error: `ยังไม่เปิดใช้งานการเข้าสู่ระบบด้วย ${name}` });
  }
  const state = jwt.sign({ r }, process.env.JWT_SECRET, { expiresIn: '10m', audience: AUD });
  res.redirect(providers[name].url(state));
};

exports.callback = (name) => async (req, res) => {
  const p = providers[name];
  let r;
  try {
    r = jwt.verify(String(req.query.state || ''), process.env.JWT_SECRET, { audience: AUD }).r;
  } catch {
    return fail(res, 400, 'state ไม่ถูกต้องหรือหมดอายุ');
  }
  if (!allowed(r)) return fail(res, 400, 'redirect ไม่ได้รับอนุญาต');
  try {
    const profile = await p.profile(String(req.query.code || ''));
    let user = await p.find(profile.id);
    if (!user) {
      if (await User.findByEmail(profile.email)) return back(res, r, { error: 'email นี้ถูกสมัครไว้แล้ว กรุณาเข้าสู่ระบบด้วยวิธีเดิม' });
      user = await User.create({ email: profile.email, name: profile.name, [p.idField]: profile.id });
    }
    back(res, r, { token: issue(user).token });
  } catch (err) {
    logError(req, err);
    back(res, r, { error: 'เข้าสู่ระบบไม่สำเร็จ' });
  }
};
