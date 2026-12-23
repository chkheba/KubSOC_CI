'use strict';

const os = require('node:os');
const { createSystemStatusService } = require('../../src/services/systemStatusService');
const { createTestConfig } = require('../helpers/testDb');

describe('SystemStatusService', () => {
  test('returns real runtime and healthy PostgreSQL probe data', async () => {
    const config = createTestConfig({
      appVersion: '2.0.0',
      deploymentId: 'k8s-rollout-12',
      nodeEnv: 'production',
    });
    const pool = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
        .mockResolvedValueOnce({
          rows: [{ database_name: 'it_service_desk', server_version: '16.4' }],
        }),
    };

    const service = createSystemStatusService({ config, pool });
    const status = await service.getSystemStatus();

    expect(status.version).toBe('2.0.0');
    expect(status.deploymentId).toBe('k8s-rollout-12');
    expect(status.environment).toBe('production');
    expect(status.hostname).toBe(os.hostname());
    expect(typeof status.uptimeSeconds).toBe('number');
    expect(status.api.status).toBe('ok');
    expect(status.database.status).toBe('ok');
    expect(status.database.name).toBe('it_service_desk');
    expect(status.database.serverVersion).toBe('16.4');
    expect(status.checks.health.httpStatus).toBe(200);
    expect(status.checks.readiness.httpStatus).toBe(200);
    expect(status.checks.readiness.status).toBe('ready');
  });

  test('reports degraded readiness when PostgreSQL fails', async () => {
    const config = createTestConfig();
    const pool = {
      query: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    };

    const service = createSystemStatusService({ config, pool });
    const status = await service.getSystemStatus();

    expect(status.api.status).toBe('ok');
    expect(status.database.status).toBe('error');
    expect(status.checks.readiness.status).toBe('not_ready');
    expect(status.checks.readiness.httpStatus).toBe(503);
  });
});
