'use strict';

const os = require('node:os');
const pino = require('pino');

const REDACT_PATHS = [
  'password',
  'currentPassword',
  'newPassword',
  'passwordHash',
  'password_hash',
  'token',
  'jwt',
  'secret',
  'authorization',
  '*.password',
  '*.currentPassword',
  '*.newPassword',
  '*.passwordHash',
  '*.password_hash',
  '*.token',
  '*.jwt',
  '*.secret',
  '*.authorization',
  'req.headers.authorization',
  'req.headers.cookie',
  'http.request.headers.authorization',
  'http.request.headers.cookie',
];

function createLogger(options = {}) {
  const {
    level = 'info',
    appVersion = '0.0.0-dev',
    deploymentId = 'local',
    nodeEnv = 'development',
    destination = process.stdout,
  } = options;

  return pino(
    {
      level,
      messageKey: 'message',
      timestamp: () => `,"@timestamp":"${new Date().toISOString()}"`,
      base: {
        pid: process.pid,
      },
      formatters: {
        level(label) {
          return { log: { level: label } };
        },
        bindings(bindings) {
          return {
            ecs: { version: '8.11.0' },
            service: {
              name: 'it-service-desk',
              version: appVersion,
              environment: nodeEnv,
            },
            process: { pid: bindings.pid },
            host: { name: bindings.hostname || os.hostname() },
          };
        },
        log(obj) {
          return {
            ...obj,
            labels: {
              deployment_id: deploymentId,
              ...(obj.labels || {}),
            },
          };
        },
      },
      redact: {
        paths: REDACT_PATHS,
        censor: '[REDACTED]',
      },
    },
    destination
  );
}

function buildUserFields({ userId, email, role }) {
  const user = {};
  if (userId !== undefined && userId !== null) {
    user.id = String(userId);
  }
  if (email) {
    user.email = email;
  }
  if (role) {
    user.roles = [role];
  }
  return Object.keys(user).length > 0 ? user : undefined;
}

function logAuthEvent(logger, details) {
  const {
    action,
    outcome,
    email,
    userId,
    role,
    clientIp,
    userAgent,
    requestId,
    reason,
  } = details;

  const entry = {
    event: {
      kind: 'event',
      category: ['authentication'],
      type: [action === 'user_logout' ? 'end' : 'start'],
      action,
      outcome,
    },
  };

  const user = buildUserFields({ userId, email, role });
  if (user) entry.user = user;
  if (clientIp) entry.client = { ip: clientIp };
  if (userAgent) entry.user_agent = { original: userAgent };
  if (requestId) entry.trace = { id: requestId };
  if (reason) entry.error = { message: reason };

  if (outcome === 'success') {
    logger.info(entry, `Authentication event: ${action} succeeded`);
  } else {
    logger.warn(entry, `Authentication event: ${action} failed`);
  }
}

function logAccessDenied(logger, details) {
  const {
    statusCode,
    method,
    path,
    clientIp,
    userAgent,
    requestId,
    userId,
    email,
    role,
    reason,
  } = details;

  const entry = {
    event: {
      kind: 'event',
      category: statusCode === 401 ? ['authentication', 'web'] : ['iam', 'web'],
      type: ['denied'],
      action: 'access_denied',
      outcome: 'failure',
    },
    http: {
      request: { method },
      response: { status_code: statusCode },
    },
    url: { path },
  };

  const user = buildUserFields({ userId, email, role });
  if (user) entry.user = user;
  if (clientIp) entry.client = { ip: clientIp };
  if (userAgent) entry.user_agent = { original: userAgent };
  if (requestId) entry.trace = { id: requestId };
  if (reason) entry.error = { message: reason };

  logger.warn(entry, `Access denied on ${method} ${path}`);
}

function logTicketEvent(logger, details) {
  const { action, ticketId, userId, email, role, requestId, changes } = details;

  let eventType = 'change';
  if (action === 'ticket_created' || action === 'ticket_commented') {
    eventType = 'creation';
  } else if (action === 'ticket_deleted') {
    eventType = 'deletion';
  }

  const entry = {
    event: {
      kind: 'event',
      category: ['database', 'web'],
      type: [eventType],
      action,
      outcome: 'success',
    },
    user: buildUserFields({ userId, email, role }),
    labels: {
      ticket_id: String(ticketId),
      ...(changes ? { ticket_changes: changes } : {}),
    },
  };

  if (requestId) entry.trace = { id: requestId };

  logger.info(entry, `Ticket event: ${action}`);
}

function logUserEvent(logger, details) {
  const {
    action,
    targetUserId,
    targetEmail,
    targetRole,
    actorId,
    actorEmail,
    actorRole,
    requestId,
    changes,
  } = details;

  const eventType = action === 'user_created' ? 'creation' : 'change';
  const entry = {
    event: {
      kind: 'event',
      category: ['iam'],
      type: [eventType],
      action,
      outcome: 'success',
    },
    user: buildUserFields({ userId: actorId, email: actorEmail, role: actorRole }),
    labels: {
      target_user_id: String(targetUserId),
      ...(targetEmail ? { target_email: targetEmail } : {}),
      ...(targetRole ? { target_role: targetRole } : {}),
      ...(changes ? { user_changes: changes } : {}),
    },
  };

  if (requestId) entry.trace = { id: requestId };

  logger.info(entry, `User event: ${action}`);
}

module.exports = {
  createLogger,
  logAuthEvent,
  logAccessDenied,
  logTicketEvent,
  logUserEvent,
  REDACT_PATHS,
};
