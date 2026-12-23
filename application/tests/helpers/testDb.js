'use strict';

const crypto = require('node:crypto');
const { Writable } = require('node:stream');
const { newDb } = require('pg-mem');
const { createPool } = require('../../src/db/pool');
const { createLogger } = require('../../src/logger/ecsLogger');
const { runMigrations } = require('../../db/migrate');
const { runSeed } = require('../../db/seed');

function createTestConfig(overrides = {}) {
  return Object.freeze({
    port: 0,
    host: '127.0.0.1',
    nodeEnv: 'test',
    logLevel: 'info',
    databaseUrl: process.env.TEST_DATABASE_URL || 'postgres://test:test@localhost:5432/test',
    jwtSecret: crypto.randomBytes(32).toString('hex'),
    jwtExpiresIn: '1h',
    appVersion: '1.2.3-test',
    deploymentId: 'deploy-test-42',
    bcryptRounds: 4,
    ...overrides,
  });
}

function createLogCapture(configOverrides = {}) {
  const rawLines = [];
  const entries = [];

  const stream = new Writable({
    write(chunk, _encoding, callback) {
      const text = chunk.toString('utf8');
      for (const line of text.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        rawLines.push(trimmed);
        try {
          entries.push(JSON.parse(trimmed));
        } catch (_err) {
          // Ignore non-JSON lines if any
        }
      }
      callback();
    },
  });

  const logger = createLogger({
    level: 'debug',
    appVersion: configOverrides.appVersion || '1.2.3-test',
    deploymentId: configOverrides.deploymentId || 'deploy-test-42',
    nodeEnv: 'test',
    destination: stream,
  });

  return {
    logger,
    rawLines,
    entries,
    clear() {
      rawLines.length = 0;
      entries.length = 0;
    },
  };
}

async function createTestDatabase() {
  const adminPassword = `Adm-${crypto.randomBytes(8).toString('hex')}`;
  const techPassword = `Tch-${crypto.randomBytes(8).toString('hex')}`;
  const userPassword = `Usr-${crypto.randomBytes(8).toString('hex')}`;

  let pool;
  let isExternal = false;

  if (process.env.TEST_DATABASE_URL) {
    isExternal = true;
    pool = createPool(process.env.TEST_DATABASE_URL);
    try {
      await runMigrations(pool);
      await pool.query(
        'TRUNCATE TABLE notifications, activity_logs, ticket_history, ticket_comments, tickets, users RESTART IDENTITY CASCADE'
      );
    } catch (err) {
      await pool.end();
      throw err;
    }
  } else {
    const memDb = newDb({ autoCreateForeignKeyIndices: true });
    const pgAdapter = memDb.adapters.createPg();
    pool = new pgAdapter.Pool();
    await runMigrations(pool);
  }

  await runSeed(pool, {
    adminPassword,
    techPassword,
    userPassword,
    bcryptRounds: 4,
  });

  return {
    pool,
    isExternal,
    credentials: {
      adminEmail: 'admin@kubesoc.local',
      adminPassword,
      techEmail: 'tech@kubesoc.local',
      tech2Email: 'tech2@kubesoc.local',
      techPassword,
      aliceEmail: 'alice@kubesoc.local',
      bobEmail: 'bob@kubesoc.local',
      userPassword,
    },
    async close() {
      await pool.end();
    },
  };
}

module.exports = {
  createTestConfig,
  createLogCapture,
  createTestDatabase,
};
