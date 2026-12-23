'use strict';

const express = require('express');
const { createAuthorize } = require('../middleware/authorize');

function createSystemRoutes({ systemStatusService, authenticate, logger }) {
  const router = express.Router();
  const requireAdmin = createAuthorize(['admin'], logger);

  router.get('/status', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const status = await systemStatusService.getSystemStatus();

      if (status.database.status !== 'ok') {
        logger.warn(
          {
            event: {
              kind: 'event',
              category: ['database'],
              type: ['error'],
              action: 'system_status_degraded',
              outcome: 'failure',
            },
            trace: req.id ? { id: req.id } : undefined,
            user: {
              id: String(req.user.id),
              email: req.user.email,
              roles: [req.user.role],
            },
          },
          'System status check reported PostgreSQL degraded'
        );
      }

      return res.status(200).json(status);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createSystemRoutes };
