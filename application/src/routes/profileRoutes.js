'use strict';

const express = require('express');
const { logUserEvent } = require('../logger/ecsLogger');

function createProfileRoutes({ userService, authenticate, logger }) {
  const router = express.Router();

  router.get('/', authenticate, async (req, res, next) => {
    try {
      const profile = await userService.getProfile(req.user);
      return res.status(200).json({ profile });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/', authenticate, async (req, res, next) => {
    try {
      const { profile, passwordChanged } = await userService.updateProfile(req.user, req.body);

      logUserEvent(logger, {
        action: passwordChanged ? 'password_changed' : 'profile_updated',
        targetUserId: profile.id,
        targetEmail: profile.email,
        targetRole: profile.role,
        actorId: req.user.id,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        requestId: req.id,
      });

      return res.status(200).json({ profile });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createProfileRoutes };
