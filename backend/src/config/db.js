const { Pool } = require('pg');
const env = require('./env');

let pool = null;

function createPool(connectionString = env.databaseUrl) {
  const isLocalDb =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1');

  return new Pool({
    connectionString,
    ...(isLocalDb ? {} : { ssl: { rejectUnauthorized: false } }),
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
}

function getPool() {
  if (!pool) {
    pool = createPool();
    pool.on('error', (err) => {
      console.error('Unexpected PostgreSQL pool error:', err.message);
    });
  }
  return pool;
}

function setPool(customPool) {
  pool = customPool;
}

async function query(text, params = []) {
  return getPool().query(text, params);
}

/**
 * Executes a callback inside an atomic PostgreSQL transaction.
 */
async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (_) {
      // Ignore rollback errors when connection is already lost
    }
    throw err;
  } finally {
    client.release();
  }
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  createPool,
  getPool,
  setPool,
  query,
  withTransaction,
  closePool,
};
