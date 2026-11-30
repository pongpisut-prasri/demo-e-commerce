const router = require('express').Router();
const { preAuthorize, isAuthenticated } = require('../middlewares/preAuthorize');
const c = require('../controllers/menuController');

router.get('/menus', preAuthorize(isAuthenticated), c.list);
module.exports = router;
