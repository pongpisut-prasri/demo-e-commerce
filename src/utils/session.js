const jwt = require('jsonwebtoken');
const { encrypt } = require('./crypto');

const publicUser = (u) => {
  const roles = u.roles?.length ? u.roles : ['customer'];
  return {
    id: u.id,
    email: u.email,
    name: u.name || u.email,
    role: roles.includes('admin') ? 'admin' : 'customer',
    roles,
    provider: u.google_id ? 'google' : u.facebook_id ? 'facebook' : 'email',
  };
};

exports.publicUser = publicUser;
exports.issue = (u) => ({
  token: jwt.sign({ data: encrypt(u.id) }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }),
  user: publicUser(u),
});
