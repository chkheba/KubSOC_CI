'use strict';

const express = require('express');

function createNotificationRoutes({ notificationService, authenticate }) {
  const router = express.Router();

  router.get('/', authenticate, async (req, res, next) => {
    try {
      const unreadOnly = req.query.unreadOnly === 'true';
      const result = await notificationService.listForUser(req.user, {
        unreadOnly,
        limit: req.query.limit,
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/read', authenticate, async (req, res, next) => {
    try {
      const result = await notificationService.markRead(req.user, req.params.id);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/read-all', authenticate, async (req, res, next) => {
    try {
      const result = await notificationService.markAllRead(req.user);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createNotificationRoutes };
