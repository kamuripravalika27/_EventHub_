const app = require('../backend/src/app');
const { runMigrations } = require('../backend/src/config/migrate');

let initPromise = null;

async function ensureInitialized() {
  if (!process.env.DATABASE_URL) {
    const err = new Error(
      'PostgreSQL DATABASE_URL is not configured in Vercel Environment Variables.'
    );
    err.statusCode = 503;
    throw err;
  }

  if (!initPromise) {
    initPromise = (async () => {
      await runMigrations();
      if (process.env.AUTO_SEED === 'true') {
        const { seed } = require('../backend/src/config/seed');
        await seed();
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }

  return initPromise;
}

module.exports = async function handler(req, res) {
  try {
    await ensureInitialized();
    return app(req, res);
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({
      success: false,
      error: err.message || 'Server initialization failed.',
    });
  }
};
