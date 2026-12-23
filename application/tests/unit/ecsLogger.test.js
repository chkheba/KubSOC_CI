'use strict';

const { logAuthEvent, logAccessDenied } = require('../../src/logger/ecsLogger');
const { createLogCapture } = require('../helpers/testDb');

describe('ECS Logger (Pino)', () => {
  test('formats base ECS metadata fields properly', () => {
    const capture = createLogCapture({
      appVersion: '1.5.0',
      deploymentId: 'deploy-99',
    });

    capture.logger.info('Service initialized');

    expect(capture.entries).toHaveLength(1);
    const log = capture.entries[0];
    expect(log['@timestamp']).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(log.ecs).toEqual({ version: '8.11.0' });
    expect(log.log).toEqual({ level: 'info' });
    expect(log.service).toEqual({
      name: 'it-service-desk',
      version: '1.5.0',
      environment: 'test',
    });
    expect(log.labels).toEqual({ deployment_id: 'deploy-99' });
    expect(log.message).toBe('Service initialized');
  });

  test('logs structured ECS authentication events', () => {
    const capture = createLogCapture();

    logAuthEvent(capture.logger, {
      action: 'user_login',
      outcome: 'failure',
      email: 'alice@kubesoc.local',
      clientIp: '10.0.0.15',
      requestId: 'req-123',
      reason: 'invalid_credentials',
    });

    expect(capture.entries).toHaveLength(1);
    const log = capture.entries[0];
    expect(log.log.level).toBe('warn');
    expect(log.event).toEqual({
      kind: 'event',
      category: ['authentication'],
      type: ['start'],
      action: 'user_login',
      outcome: 'failure',
    });
    expect(log.user).toEqual({ email: 'alice@kubesoc.local' });
    expect(log.client).toEqual({ ip: '10.0.0.15' });
    expect(log.error).toEqual({ message: 'invalid_credentials' });
  });

  test('logs structured ECS access_denied events for 403', () => {
    const capture = createLogCapture();

    logAccessDenied(capture.logger, {
      statusCode: 403,
      method: 'PATCH',
      path: '/api/tickets/4',
      clientIp: '10.0.0.20',
      userId: 2,
      email: 'alice@kubesoc.local',
      role: 'user',
      reason: 'insufficient_role',
    });

    expect(capture.entries).toHaveLength(1);
    const log = capture.entries[0];
    expect(log.log.level).toBe('warn');
    expect(log.event).toEqual({
      kind: 'event',
      category: ['iam', 'web'],
      type: ['denied'],
      action: 'access_denied',
      outcome: 'failure',
    });
    expect(log.http).toEqual({
      request: { method: 'PATCH' },
      response: { status_code: 403 },
    });
    expect(log.url).toEqual({ path: '/api/tickets/4' });
  });

  test('redacts sensitive fields such as passwords, tokens and authorization headers', () => {
    const capture = createLogCapture();
    const secretPassword = 'SensitiveValue-NeverLog-999';
    const secretToken = 'eyJhbGciOiJIUzI1NiJ9.payload.sig';

    capture.logger.info(
      {
        password: secretPassword,
        token: secretToken,
        req: { headers: { authorization: `Bearer ${secretToken}` } },
      },
      'Redaction verification'
    );

    const raw = capture.rawLines.join('\n');
    expect(raw).not.toContain(secretPassword);
    expect(raw).not.toContain(secretToken);
    expect(capture.entries[0].password).toBe('[REDACTED]');
    expect(capture.entries[0].token).toBe('[REDACTED]');
    expect(capture.entries[0].req.headers.authorization).toBe('[REDACTED]');
  });
});
