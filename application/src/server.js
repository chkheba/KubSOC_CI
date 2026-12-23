'use strict';

const { loadConfig } = require('./config/env');
const { createLogger } = require('./logger/ecsLogger');
const { createPool } = require('./db/pool');
const { createApp } = require('./app');

function startServer() {
  const config = loadConfig(process.env, { loadDotenv: true, requireDatabase: true });
  const logger = createLogger({
    level: config.logLevel,
    appVersion: config.appVersion,
    deploymentId: config.deploymentId,
    nodeEnv: config.nodeEnv,
  });

  const pool = createPool(config.databaseUrl);
  pool.on('error', (err) => {
    logger.error(
      {
        event: {
          kind: 'event',
          category: ['database'],
          type: ['error'],
          action: 'pool_error',
          outcome: 'failure',
        },
        error: { type: err.name, message: err.message },
      },
      'Unexpected PostgreSQL pool error'
    );
  });

  const app = createApp({ config, pool, logger });

  const server = app.listen(config.port, config.host, () => {
    logger.info(
      {
        event: {
          kind: 'event',
          category: ['process'],
          type: ['start'],
          action: 'server_started',
          outcome: 'success',
        },
        server: {
          address: config.host,
          port: config.port,
        },
      },
      `IT Service Desk listening on http://${config.host}:${config.port}`
    );
  });

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;

    logger.info(
      {
        event: {
          kind: 'event',
          category: ['process'],
          type: ['end'],
          action: 'server_shutdown',
          outcome: 'success',
        },
        labels: { signal },
      },
      `Received ${signal}, shutting down gracefully`
    );

    server.close(async () => {
      try {
        await pool.end();
        process.exit(0);
      } catch (err) {
        logger.error({ error: { message: err.message } }, 'Error while closing database pool');
        process.exit(1);
      }
    });

    setTimeout(() => {
      process.exit(1);
    }, 10000).unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  return { server, pool, logger, config };
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
