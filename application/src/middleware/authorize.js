'use strict';

const { logAccessDenied } = require('../logger/ecsLogger');

function createAuthorize(allowedRoles, logger) {
  return function authorize(req, res, next) {
    const cleanPath = (req.originalUrl || req.url || '/').split('?')[0];

    if (!req.user || !allowedRoles.includes(req.user.role)) {
      logAccessDenied(logger, {
        statusCode: 403,
        method: req.method,
        path: cleanPath,
        clientIp: req.ip,
        userAgent: req.get('user-agent'),
        requestId: req.id,
        userId: req.user ? req.user.id : undefined,
        email: req.user ? req.user.email : undefined,
        role: req.user ? req.user.role : undefined,
        reason: 'insufficient_role',
      });
      return res.status(403).json({ error: 'Accès refusé : droits insuffisants.' });
    }

    return next();
  };
}

module.exports = { createAuthorize };
