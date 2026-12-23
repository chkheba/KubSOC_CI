'use strict';

const express = require('express');
const { createAuthorize } = require('../middleware/authorize');
const { logAccessDenied, logTicketEvent } = require('../logger/ecsLogger');

function createTicketRoutes({ ticketService, authenticate, logger }) {
  const router = express.Router();
  const requireAdmin = createAuthorize(['admin'], logger);

  router.get('/', authenticate, async (req, res, next) => {
    try {
      const tickets = await ticketService.listTickets(req.user, {
        status: req.query.status,
        priority: req.query.priority,
      });
      return res.status(200).json({ tickets });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', authenticate, async (req, res, next) => {
    try {
      const ticket = await ticketService.getTicketById(req.user, req.params.id);
      return res.status(200).json({ ticket });
    } catch (err) {
      if (err && err.statusCode === 403) {
        logAccessDenied(logger, {
          statusCode: 403,
          method: req.method,
          path: (req.originalUrl || req.url).split('?')[0],
          clientIp: req.ip,
          userAgent: req.get('user-agent'),
          requestId: req.id,
          userId: req.user.id,
          email: req.user.email,
          role: req.user.role,
          reason: 'ticket_ownership_denied',
        });
      }
      return next(err);
    }
  });

  router.post('/', authenticate, async (req, res, next) => {
    try {
      const ticket = await ticketService.createTicket(req.user, req.body);

      logTicketEvent(logger, {
        action: 'ticket_created',
        ticketId: ticket.id,
        userId: req.user.id,
        email: req.user.email,
        role: req.user.role,
        requestId: req.id,
      });

      return res.status(201).json({ ticket });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const { ticket, changes } = await ticketService.updateTicket(
        req.user,
        req.params.id,
        req.body
      );

      logTicketEvent(logger, {
        action: 'ticket_updated',
        ticketId: ticket.id,
        userId: req.user.id,
        email: req.user.email,
        role: req.user.role,
        requestId: req.id,
        changes,
      });

      return res.status(200).json({ ticket });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createTicketRoutes };
