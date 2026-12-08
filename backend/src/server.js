const app = require('./app');
const env = require('./config/env');
const { bootstrapDatabase, teardownDatabase } = require('./config/bootstrap');
const {
  startHoldExpiryWorker,
  stopHoldExpiryWorker,
} = require('./jobs/holdExpiryWorker');

let server = null;

async function startServer() {
  try {
    await bootstrapDatabase();
    if (process.env.AUTO_SEED === 'true') {
      const { seed } = require('./config/seed');
      await seed();
    }
    startHoldExpiryWorker();

    server = app.listen(env.port, () => {
      console.log(`EventHub API running on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('Failed to start EventHub server:', err);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  stopHoldExpiryWorker();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await teardownDatabase();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

if (require.main === module) {
  startServer();
}

module.exports = { startServer, shutdown };
