const Menu = require('../models/menuModel');
const { fail, logError } = require('../middlewares/errors');

// req.roles is the current user's roles, loaded from the database by preAuthorize — never client input.
exports.list = async (req, res) => {
  try {
    res.json({ data: await Menu.findByRoles(req.roles) });
  } catch (err) {
    logError(req, err);
    fail(res, 500, 'เกิดข้อผิดพลาดภายในระบบ');
  }
};
