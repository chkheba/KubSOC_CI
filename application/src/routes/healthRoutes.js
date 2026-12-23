'use strict';

const express = require('express');
const { checkDatabaseHealth } = require('../db/pool');

function createHealthRoutes({ config, pool, logger }) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/ready', async (req, res) => {
    try {
      await checkDatabaseHealth(pool);
      return res.status(200).json({
        status: 'ready',
        checks: {
          database: 'ok',
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      logger.error(
        {
          event: {
            kind: 'event',
            category: ['database'],
            type: ['error'],
            action: 'readiness_check',
            outcome: 'failure',
          },
          trace: req.id ? { id: req.id } : undefined,
          error: {
            type: err ? err.name : 'DatabaseError',
            message: 'PostgreSQL readiness check failed',
          },
        },
        'Readiness check failed: PostgreSQL unavailable'
      );

      return res.status(503).json({
        status: 'not_ready',
        checks: {
          database: 'error',
        },
        timestamp: new Date().toISOString(),
      });
    }
  });

  router.get('/version', (_req, res) => {
    res.status(200).json({
      service: 'it-service-desk',
      version: config.appVersion,
      deploymentId: config.deploymentId,
    });
  });

  return router;
}

module.exports = { createHealthRoutes };
