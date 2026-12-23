'use strict';

const express = require('express');
const { logAuthEvent } = require('../logger/ecsLogger');

function createAuthRoutes({ authService, authenticate, logger }) {
  const router = express.Router();

  router.post('/login', async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      const result = await authService.login({ email, password });

      if (!result.authenticated) {
        logAuthEvent(logger, {
          action: 'user_login',
          outcome: 'failure',
          email: result.email,
          userId: result.userId,
          role: result.role,
          clientIp: req.ip,
          userAgent: req.get('user-agent'),
          requestId: req.id,
          reason: result.reason,
        });
        return res.status(401).json({ error: 'Identifiants invalides.' });
      }

      logAuthEvent(logger, {
        action: 'user_login',
        outcome: 'success',
        email: result.user.email,
        userId: result.user.id,
        role: result.user.role,
        clientIp: req.ip,
        userAgent: req.get('user-agent'),
        requestId: req.id,
      });

      return res.status(200).json({
        token: result.token,
        user: result.user,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/logout', authenticate, (req, res) => {
    logAuthEvent(logger, {
      action: 'user_logout',
      outcome: 'success',
      email: req.user.email,
      userId: req.user.id,
      role: req.user.role,
      clientIp: req.ip,
      userAgent: req.get('user-agent'),
      requestId: req.id,
    });

    return res.status(200).json({ message: 'Déconnexion réussie.' });
  });

  router.get('/api/auth/me', authenticate, (req, res) => {
    return res.status(200).json({ user: req.user });
  });

  return router;
}

module.exports = { createAuthRoutes };
