const path = require('path');
const env = require('./env');
const db = require('./db');
const { runMigrations } = require('./migrate');

let embeddedPgInstance = null;

async function bootstrapDatabase() {
  if (env.useEmbeddedPg) {
    const EmbeddedPostgres =
      require('embedded-postgres').default || require('embedded-postgres');
    const dataDir = path.resolve(__dirname, '../../.embedded-pg');
    embeddedPgInstance = new EmbeddedPostgres({
      databaseDir: dataDir,
      user: 'postgres',
      password: 'eventhub',
      port: env.embeddedPgPort,
      persistent: true,
    });
    await embeddedPgInstance.initialise().catch(() => {});
    await embeddedPgInstance.start();
    await embeddedPgInstance.createDatabase('eventhub').catch(() => {});

    const connString = `postgresql://postgres:eventhub@localhost:${env.embeddedPgPort}/eventhub`;
    db.setPool(db.createPool(connString));
    console.log(`[DB] Embedded PostgreSQL listening on port ${env.embeddedPgPort}`);
  } else {
    await db.query('SELECT 1');
    console.log('[DB] Connected to PostgreSQL.');
  }

  await runMigrations();
}

async function teardownDatabase() {
  await db.closePool();
  if (embeddedPgInstance) {
    await embeddedPgInstance.stop();
    embeddedPgInstance = null;
  }
}

module.exports = {
  bootstrapDatabase,
  teardownDatabase,
};
