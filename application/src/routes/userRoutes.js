'use strict';

const express = require('express');
const { createAuthorize } = require('../middleware/authorize');
const { logUserEvent } = require('../logger/ecsLogger');

function createUserRoutes({ userService, ticketService, authenticate, logger }) {
  const router = express.Router();
  const requireAdmin = createAuthorize(['admin'], logger);

  router.get('/admins', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const admins = await ticketService.listAdmins(req.user);
      return res.status(200).json({ admins });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/technicians', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const technicians = await ticketService.listTechnicians(req.user);
      return res.status(200).json({ technicians });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/assignees', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const assignees = await ticketService.listAssignees(req.user);
      return res.status(200).json({ assignees });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const users = await userService.listUsers(req.user, {
        role: req.query.role,
        search: req.query.search,
      });
      return res.status(200).json({ users });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const user = await userService.createUser(req.user, req.body);

      logUserEvent(logger, {
        action: 'user_created',
        targetUserId: user.id,
        targetEmail: user.email,
        targetRole: user.role,
        actorId: req.user.id,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        requestId: req.id,
      });

      return res.status(201).json({ user });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const { user, changes } = await userService.updateUser(req.user, req.params.id, req.body);

      logUserEvent(logger, {
        action: 'user_updated',
        targetUserId: user.id,
        targetEmail: user.email,
        targetRole: user.role,
        actorId: req.user.id,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        requestId: req.id,
        changes,
      });

      return res.status(200).json({ user });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createUserRoutes };
