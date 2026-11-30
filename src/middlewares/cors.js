module.exports = (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && (process.env.FRONTEND_ORIGINS || '').split(',').includes(origin)) {
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE',
      Vary: 'Origin',
    });
    if (req.method === 'OPTIONS') return res.sendStatus(204);
  }
  next();
};
