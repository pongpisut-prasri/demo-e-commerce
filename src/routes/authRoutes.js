const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const c = require('../controllers/authController');
const o = require('../controllers/oauthController');
const { preAuthorize, permitAll, isAuthenticated } = require('../middlewares/preAuthorize');
const { fail } = require('../middlewares/errors');

// Throttle brute-force on credential endpoints.
router.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 50,
  handler: (req, res) => fail(res, 429, 'มีการเรียกใช้งานบ่อยเกินไป กรุณาลองใหม่ภายหลัง'),
}));
const anyone = preAuthorize(permitAll);
router.post('/register', anyone, c.register);
router.post('/login', anyone, c.login);
router.post('/google', anyone, c.google);
router.get('/me', preAuthorize(isAuthenticated), c.me);
router.post('/logout', anyone, c.logout);
router.get('/google', anyone, o.start('google'));
router.get('/google/callback', anyone, o.callback('google'));
router.get('/facebook', anyone, o.start('facebook'));
router.get('/facebook/callback', anyone, o.callback('facebook'));
module.exports = router;
