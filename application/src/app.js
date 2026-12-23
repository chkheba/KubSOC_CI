'use strict';

const path = require('node:path');
const express = require('express');
const { createRequestLogger } = require('./middleware/requestLogger');
const { createAuthenticate } = require('./middleware/authenticate');
const { createErrorHandler } = require('./middleware/errorHandler');
const { createUserRepository } = require('./repositories/userRepository');
const { createTicketRepository } = require('./repositories/ticketRepository');
const { createAuthService } = require('./services/authService');
const { createTicketService } = require('./services/ticketService');
const { createHealthRoutes } = require('./routes/healthRoutes');
const { createAuthRoutes } = require('./routes/authRoutes');
const { createTicketRoutes } = require('./routes/ticketRoutes');

function createApp({ config, pool, logger }) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use(createRequestLogger(logger));
  app.use(express.json({ limit: '100kb' }));

  const userRepository = createUserRepository(pool);
  const ticketRepository = createTicketRepository(pool);
  const authService = createAuthService({ userRepository, config });
  const ticketService = createTicketService({ ticketRepository });
  const authenticate = createAuthenticate({ authService, logger });

  app.use(createHealthRoutes({ config, pool, logger }));
  app.use(createAuthRoutes({ authService, authenticate, logger }));
  app.use('/api/tickets', createTicketRoutes({ ticketService, authenticate, logger }));

  const publicDir = path.resolve(__dirname, '..', 'public');
  app.use(express.static(publicDir));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Ressource API introuvable.' });
  });

  app.get('*', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  app.use(createErrorHandler(logger));

  return app;
}

module.exports = { createApp };
