'use strict';

const express = require('express');

function createDashboardRoutes({ ticketService, authenticate }) {
  const router = express.Router();

  router.get('/stats', authenticate, async (req, res, next) => {
    try {
      const stats = await ticketService.getDashboardStats(req.user);
      return res.status(200).json(stats);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createDashboardRoutes };
