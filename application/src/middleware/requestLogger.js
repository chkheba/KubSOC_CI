'use strict';

const crypto = require('node:crypto');

function createRequestLogger(logger) {
  return function requestLogger(req, res, next) {
    const startTime = process.hrtime.bigint();
    const requestId = req.get('x-request-id') || crypto.randomUUID();
    req.id = requestId;
    res.setHeader('X-Request-Id', requestId);

    res.on('finish', () => {
      const durationNs = Number(process.hrtime.bigint() - startTime);
      const statusCode = res.statusCode;
      const cleanPath = (req.originalUrl || req.url || '/').split('?')[0];

      const entry = {
        event: {
          kind: 'event',
          category: ['web'],
          type: ['access'],
          action: 'http_request',
          outcome: statusCode >= 400 ? 'failure' : 'success',
          duration: durationNs,
        },
        http: {
          request: {
            method: req.method,
            id: requestId,
          },
          response: {
            status_code: statusCode,
          },
        },
        url: {
          path: cleanPath,
        },
        client: {
          ip: req.ip,
        },
        user_agent: {
          original: req.get('user-agent') || '',
        },
        trace: {
          id: requestId,
        },
      };

      if (req.user) {
        entry.user = {
          id: String(req.user.id),
          email: req.user.email,
          roles: [req.user.role],
        };
      }

      const message = `${req.method} ${cleanPath} ${statusCode}`;
      if (statusCode >= 500) {
        logger.error(entry, message);
      } else if (statusCode >= 400) {
        logger.warn(entry, message);
      } else {
        logger.info(entry, message);
      }
    });

    next();
  };
}

module.exports = { createRequestLogger };
