'use strict';

const { logAccessDenied } = require('../logger/ecsLogger');

function createAuthenticate({ authService, logger }) {
  return function authenticate(req, res, next) {
    const authHeader = req.get('authorization') || '';
    const cleanPath = (req.originalUrl || req.url || '/').split('?')[0];

    if (!authHeader.startsWith('Bearer ')) {
      logAccessDenied(logger, {
        statusCode: 401,
        method: req.method,
        path: cleanPath,
        clientIp: req.ip,
        userAgent: req.get('user-agent'),
        requestId: req.id,
        reason: 'missing_bearer_token',
      });
      return res.status(401).json({ error: 'Authentification requise.' });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      logAccessDenied(logger, {
        statusCode: 401,
        method: req.method,
        path: cleanPath,
        clientIp: req.ip,
        userAgent: req.get('user-agent'),
        requestId: req.id,
        reason: 'empty_bearer_token',
      });
      return res.status(401).json({ error: 'Authentification requise.' });
    }

    try {
      const payload = authService.verifyToken(token);
      req.user = {
        id: Number(payload.sub),
        email: payload.email,
        fullName: payload.name,
        role: payload.role,
      };
      return next();
    } catch (_err) {
      logAccessDenied(logger, {
        statusCode: 401,
        method: req.method,
        path: cleanPath,
        clientIp: req.ip,
        userAgent: req.get('user-agent'),
        requestId: req.id,
        reason: 'invalid_or_expired_token',
      });
      return res.status(401).json({ error: 'Session invalide ou expirée.' });
    }
  };
}

module.exports = { createAuthenticate };
