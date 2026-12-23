'use strict';

class AppError extends Error {
  constructor(statusCode, message, code = 'APP_ERROR') {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function createErrorHandler(logger) {
  return function errorHandler(err, req, res, _next) {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Corps de requête JSON invalide.' });
    }

    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ error: err.message });
    }

    logger.error(
      {
        event: {
          kind: 'event',
          category: ['web'],
          type: ['error'],
          action: 'unhandled_error',
          outcome: 'failure',
        },
        http: {
          request: { method: req.method, id: req.id },
          response: { status_code: 500 },
        },
        url: { path: req.originalUrl ? req.originalUrl.split('?')[0] : req.url },
        trace: req.id ? { id: req.id } : undefined,
        error: {
          type: err ? err.name : 'Error',
          message: err ? err.message : 'Unknown error',
        },
      },
      'Unhandled application error'
    );

    return res.status(500).json({ error: 'Erreur interne du serveur.' });
  };
}

module.exports = { AppError, createErrorHandler };
