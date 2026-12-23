'use strict';

require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { createPool } = require('../src/db/pool');
const { createLogger } = require('../src/logger/ecsLogger');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function runMigrations(pool, options = {}) {
  const logger = options.logger || null;
  const migrationsDir = options.migrationsDir || MIGRATIONS_DIR;

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const appliedResult = await pool.query('SELECT filename FROM schema_migrations');
  const applied = new Set(appliedResult.rows.map((row) => row.filename));
  const newlyApplied = [];

  for (const file of files) {
    if (applied.has(file)) {
      continue;
    }

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
      await client.query('COMMIT');
      newlyApplied.push(file);
      if (logger) {
        logger.info({ labels: { migration: file } }, 'Database migration applied');
      }
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  return newlyApplied;
}

async function main() {
  const logger = createLogger({
    level: process.env.LOG_LEVEL || 'info',
    appVersion: process.env.APP_VERSION || '0.0.0-dev',
    deploymentId: process.env.DEPLOYMENT_ID || 'local',
    nodeEnv: process.env.NODE_ENV || 'development',
  });

  if (!process.env.DATABASE_URL) {
    logger.error('DATABASE_URL environment variable is required to run migrations');
    process.exit(1);
  }

  const pool = createPool(process.env.DATABASE_URL);

  try {
    const applied = await runMigrations(pool, { logger });
    logger.info(
      { labels: { applied_count: applied.length } },
      applied.length > 0 ? 'Migrations completed successfully' : 'Database schema is already up to date'
    );
  } catch (err) {
    logger.error({ error: { message: err.message } }, 'Database migration failed');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main();
}

module.exports = { runMigrations };
