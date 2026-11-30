require('dotenv').config();
if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required');
if (!/^[0-9a-f]{64}$/i.test(process.env.DATA_ENCRYPTION_KEY || '')) throw new Error('DATA_ENCRYPTION_KEY must be 64 hex chars (32 bytes)');
require('./app').listen(process.env.PORT || 3000);
