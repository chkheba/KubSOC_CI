'use strict';

const express = require('express');
const { createAuthorize } = require('../middleware/authorize');
const { AppError } = require('../middleware/errorHandler');

const VALID_ACTIONS = Object.freeze([
  'ticket_created',
  'ticket_updated',
  'ticket_assigned',
  'ticket_commented',
  'ticket_deleted',
  'resolution_submitted',
  'resolution_approved',
  'resolution_rejected',
  'user_created',
  'user_updated',
]);

function createActivityRoutes({ activityLogRepository, authenticate, logger }) {
  const router = express.Router();
  const requireAdmin = createAuthorize(['admin'], logger);

  router.get('/', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const action = req.query.action ? String(req.query.action).trim() : undefined;
      if (action && !VALID_ACTIONS.includes(action)) {
        throw new AppError(400, 'Filtre d’action invalide.', 'INVALID_ACTION');
      }

      let limit = 50;
      if (req.query.limit !== undefined && req.query.limit !== '') {
        const parsed = Number(req.query.limit);
        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 200) {
          throw new AppError(400, 'Limite invalide (1 à 200).', 'INVALID_LIMIT');
        }
        limit = parsed;
      }

      const logs = await activityLogRepository.findAll({ action, limit });
      return res.status(200).json({ logs });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createActivityRoutes, VALID_ACTIONS };
