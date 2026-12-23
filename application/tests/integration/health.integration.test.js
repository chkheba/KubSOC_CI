'use strict';

const request = require('supertest');
const { createApp } = require('../../src/app');
const {
  createTestConfig,
  createLogCapture,
  createTestDatabase,
} = require('../helpers/testDb');

describe('DevOps endpoints integration (/health, /ready, /version)', () => {
  let db;
  let app;
  let config;

  beforeAll(async () => {
    db = await createTestDatabase();
    config = createTestConfig({
      appVersion: '2.4.1',
      deploymentId: 'k8s-rel-77',
    });
    const capture = createLogCapture(config);
    app = createApp({ config, pool: db.pool, logger: capture.logger });
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  test('GET /health returns 200 with application status', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.uptime).toBe('number');
    expect(res.body.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  test('GET /ready returns 200 when PostgreSQL is reachable', async () => {
    const res = await request(app).get('/ready');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ready');
    expect(res.body.checks).toEqual({ database: 'ok' });
  });

  test('GET /ready returns 503 when PostgreSQL is unreachable', async () => {
    const brokenPool = {
      query: jest.fn().mockRejectedValue(new Error('connection refused')),
    };
    const capture = createLogCapture(config);
    const brokenApp = createApp({ config, pool: brokenPool, logger: capture.logger });

    const res = await request(brokenApp).get('/ready');

    expect(res.status).toBe(503);
    expect(res.body.status).toBe('not_ready');
    expect(res.body.checks).toEqual({ database: 'error' });

    const readinessLog = capture.entries.find(
      (entry) => entry.event && entry.event.action === 'readiness_check'
    );
    expect(readinessLog).toBeDefined();
    expect(readinessLog.event.outcome).toBe('failure');
  });

  test('GET /version returns deployed APP_VERSION and DEPLOYMENT_ID', async () => {
    const res = await request(app).get('/version');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      service: 'it-service-desk',
      version: '2.4.1',
      deploymentId: 'k8s-rel-77',
    });
  });
});
