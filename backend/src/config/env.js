const path = require('path');
const dotenv = require('dotenv');

// Load from backend/.env first, fallback to root .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const env = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://postgres:postgres@localhost:5432/eventhub',
  useEmbeddedPg: process.env.USE_EMBEDDED_PG === 'true',
  embeddedPgPort: parseInt(process.env.EMBEDDED_PG_PORT || '5433', 10),
  jwtSecret: process.env.JWT_SECRET || 'eventhub_dev_secret_change_in_prod',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  holdDurationSeconds: parseInt(process.env.HOLD_DURATION_SECONDS || '120', 10),
  expiryWorkerIntervalMs: parseInt(
    process.env.EXPIRY_WORKER_INTERVAL_MS || '5000',
    10
  ),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5000',
};

module.exports = env;
