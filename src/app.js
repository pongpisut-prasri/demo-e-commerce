const express = require('express');
const app = express();
app.use(require('./middlewares/cors'));
app.use(express.json({ limit: '10kb' }));
app.use('/uploads', express.static(require('./utils/upload').ROOT, {
  setHeaders: (res) => res.set('X-Content-Type-Options', 'nosniff'),
}));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api', require('./routes/storeRoutes'));
app.use('/api', require('./routes/menuRoutes'));
app.use(require('./middlewares/errors').errorHandler);
module.exports = app;
