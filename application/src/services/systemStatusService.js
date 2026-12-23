'use strict';

const os = require('node:os');
const { checkDatabaseHealth } = require('../db/pool');

function createSystemStatusService({ config, pool }) {
  const startedAt = new Date().toISOString();

  return {
    async getSystemStatus() {
      const checkedAt = new Date().toISOString();
      const startNs = process.hrtime.bigint();
      let dbStatus = 'ok';
      let dbLatencyMs = 0;
      let dbName = null;
      let dbVersion = null;
      let dbError = null;

      try {
        await checkDatabaseHealth(pool);
        dbLatencyMs = Number((Number(process.hrtime.bigint() - startNs) / 1e6).toFixed(2));

        try {
          const metaRes = await pool.query(
            'SELECT current_database() AS database_name, current_setting(\'server_version\') AS server_version'
          );
          if (metaRes.rows && metaRes.rows[0]) {
            dbName = metaRes.rows[0].database_name || null;
            dbVersion = metaRes.rows[0].server_version || null;
          }
        } catch (_metaErr) {
          // Optional metadata query (e.g. skipped in lightweight test adapters)
        }
      } catch (_err) {
        dbLatencyMs = Number((Number(process.hrtime.bigint() - startNs) / 1e6).toFixed(2));
        dbStatus = 'error';
        dbError = 'PostgreSQL unavailable';
      }

      const uptimeSeconds = Math.floor(process.uptime());

      return {
        service: 'it-service-desk',
        version: config.appVersion,
        environment: config.nodeEnv,
        deploymentId: config.deploymentId,
        hostname: os.hostname(),
        uptimeSeconds,
        startedAt,
        timestamp: checkedAt,
        api: {
          status: 'ok',
          nodeVersion: process.version,
          pid: process.pid,
        },
        database: {
          status: dbStatus,
          latencyMs: dbLatencyMs,
          name: dbName,
          serverVersion: dbVersion,
          ...(dbError ? { error: dbError } : {}),
        },
        checks: {
          health: {
            endpoint: '/health',
            status: 'ok',
            httpStatus: 200,
            checkedAt,
          },
          readiness: {
            endpoint: '/ready',
            status: dbStatus === 'ok' ? 'ready' : 'not_ready',
            httpStatus: dbStatus === 'ok' ? 200 : 503,
            database: dbStatus,
            latencyMs: dbLatencyMs,
            checkedAt,
          },
        },
      };
    },
  };
}

module.exports = { createSystemStatusService };
