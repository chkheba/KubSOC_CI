'use strict';

const { Pool } = require('pg');

function createPool(databaseUrl, extraOptions = {}) {
  return new Pool({
    connectionString: databaseUrl,
    max: extraOptions.max || 10,
    idleTimeoutMillis: extraOptions.idleTimeoutMillis || 30000,
    connectionTimeoutMillis: extraOptions.connectionTimeoutMillis || 5000,
    ...extraOptions,
  });
}

async function checkDatabaseHealth(pool) {
  await pool.query('SELECT 1');
  return true;
}

module.exports = { createPool, checkDatabaseHealth };
