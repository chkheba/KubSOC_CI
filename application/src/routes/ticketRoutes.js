'use strict';

const express = require('express');
const { createAuthorize } = require('../middleware/authorize');
const { logAccessDenied, logTicketEvent } = require('../logger/ecsLogger');

function createTicketRoutes({ ticketService, authenticate, logger }) {
  const router = express.Router();
  const requireAdmin = createAuthorize(['admin'], logger);
  const requireTechOrAdmin = createAuthorize(['technician', 'admin'], logger);

  function logForbiddenIfNeeded(err, req, reason) {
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
        reason: err.code || reason,
      });
    }
  }

  router.get('/', authenticate, async (req, res, next) => {
    try {
      const tickets = await ticketService.listTickets(req.user, {
        status: req.query.status,
        priority: req.query.priority,
        category: req.query.category,
        resolutionStatus: req.query.resolutionStatus,
        assignedTo: req.query.assignedTo,
        scope: req.query.scope,
        search: req.query.search,
        sortBy: req.query.sortBy,
        sortDir: req.query.sortDir,
      });
      return res.status(200).json({ tickets });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', authenticate, async (req, res, next) => {
    try {
      const details = await ticketService.getTicketDetails(req.user, req.params.id);
      return res.status(200).json(details);
    } catch (err) {
      logForbiddenIfNeeded(err, req, 'ticket_ownership_denied');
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

  router.patch('/:id', authenticate, async (req, res, next) => {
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
      logForbiddenIfNeeded(err, req, 'ticket_update_denied');
      return next(err);
    }
  });

  router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const result = await ticketService.deleteTicket(req.user, req.params.id);

      logTicketEvent(logger, {
        action: 'ticket_deleted',
        ticketId: result.deletedId,
        userId: req.user.id,
        email: req.user.email,
        role: req.user.role,
        requestId: req.id,
      });

      return res.status(200).json({
        message: 'Ticket supprimé.',
        deletedId: result.deletedId,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:id/resolution', authenticate, requireTechOrAdmin, async (req, res, next) => {
    try {
      const ticket = await ticketService.submitResolution(req.user, req.params.id, req.body);

      logTicketEvent(logger, {
        action: 'ticket_resolution_submitted',
        ticketId: ticket.id,
        userId: req.user.id,
        email: req.user.email,
        role: req.user.role,
        requestId: req.id,
      });

      return res.status(200).json({ ticket });
    } catch (err) {
      logForbiddenIfNeeded(err, req, 'resolution_submit_denied');
      return next(err);
    }
  });

  router.post('/:id/resolution/review', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const ticket = await ticketService.reviewResolution(req.user, req.params.id, req.body);
      const action =
        ticket.resolutionStatus === 'approved'
          ? 'ticket_resolution_approved'
          : 'ticket_resolution_rejected';

      logTicketEvent(logger, {
        action,
        ticketId: ticket.id,
        userId: req.user.id,
        email: req.user.email,
        role: req.user.role,
        requestId: req.id,
        changes: {
          status: ticket.status,
          resolutionStatus: ticket.resolutionStatus,
        },
      });

      return res.status(200).json({ ticket });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:id/comments', authenticate, async (req, res, next) => {
    try {
      const comment = await ticketService.addComment(req.user, req.params.id, req.body);

      logTicketEvent(logger, {
        action: 'ticket_commented',
        ticketId: comment.ticketId,
        userId: req.user.id,
        email: req.user.email,
        role: req.user.role,
        requestId: req.id,
      });

      return res.status(201).json({ comment });
    } catch (err) {
      logForbiddenIfNeeded(err, req, 'ticket_comment_ownership_denied');
      return next(err);
    }
  });

  return router;
}

module.exports = { createTicketRoutes };
