'use strict';

const os = require('node:os');
const request = require('supertest');
const { createApp } = require('../../src/app');
const {
  createTestConfig,
  createLogCapture,
  createTestDatabase,
} = require('../helpers/testDb');

describe('Portal endpoints integration (dashboard, system status, activity logs, admins)', () => {
  let db;
  let app;
  let config;
  let logCapture;
  let adminToken;
  let aliceToken;

  beforeAll(async () => {
    db = await createTestDatabase();
    config = createTestConfig({
      appVersion: '2.0.0-portal',
      deploymentId: 'k8s-deploy-105',
      nodeEnv: 'staging',
    });
    logCapture = createLogCapture(config);
    app = createApp({ config, pool: db.pool, logger: logCapture.logger });

    const [adminRes, aliceRes] = await Promise.all([
      request(app)
        .post('/login')
        .send({ email: db.credentials.adminEmail, password: db.credentials.adminPassword }),
      request(app)
        .post('/login')
        .send({ email: db.credentials.aliceEmail, password: db.credentials.userPassword }),
    ]);

    adminToken = adminRes.body.token;
    aliceToken = aliceRes.body.token;
  });

  beforeEach(() => {
    logCapture.clear();
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  test('GET /api/dashboard/stats returns role-scoped KPIs and breakdowns', async () => {
    const [adminStats, userStats] = await Promise.all([
      request(app).get('/api/dashboard/stats').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/dashboard/stats').set('Authorization', `Bearer ${aliceToken}`),
    ]);

    expect(adminStats.status).toBe(200);
    expect(userStats.status).toBe(200);
    expect(adminStats.body.summary.total).toBeGreaterThan(userStats.body.summary.total);
    expect(adminStats.body.byStatus).toHaveProperty('open');
    expect(adminStats.body.byPriority).toHaveProperty('critical');
    expect(adminStats.body.byCategory).toHaveProperty('network');
    expect(Array.isArray(adminStats.body.recentTickets)).toBe(true);
  });

  test('GET /api/system/status is admin-only and returns real telemetry', async () => {
    const forbidden = await request(app)
      .get('/api/system/status')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(forbidden.status).toBe(403);

    const deniedLog = logCapture.entries.find(
      (entry) => entry.event && entry.event.action === 'access_denied'
    );
    expect(deniedLog).toBeDefined();

    const ok = await request(app)
      .get('/api/system/status')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(ok.status).toBe(200);
    expect(ok.body.version).toBe('2.0.0-portal');
    expect(ok.body.deploymentId).toBe('k8s-deploy-105');
    expect(ok.body.environment).toBe('staging');
    expect(ok.body.hostname).toBe(os.hostname());
    expect(typeof ok.body.uptimeSeconds).toBe('number');
    expect(ok.body.api.status).toBe('ok');
    expect(ok.body.database.status).toBe('ok');
    expect(ok.body.checks.health.httpStatus).toBe(200);
    expect(ok.body.checks.readiness.httpStatus).toBe(200);
  });

  test('GET /api/activity-logs is admin-only and records administrative updates', async () => {
    const forbidden = await request(app)
      .get('/api/activity-logs')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(forbidden.status).toBe(403);

    const listRes = await request(app)
      .get('/api/tickets')
      .set('Authorization', `Bearer ${adminToken}`);
    const targetId = listRes.body.tickets[0].id;

    await request(app)
      .patch(`/api/tickets/${targetId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'critical' });

    const logsRes = await request(app)
      .get('/api/activity-logs')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(logsRes.status).toBe(200);
    expect(Array.isArray(logsRes.body.logs)).toBe(true);
    expect(logsRes.body.logs.length).toBeGreaterThanOrEqual(1);
    expect(logsRes.body.logs[0]).toMatchObject({
      actorEmail: expect.any(String),
      action: expect.any(String),
      summary: expect.any(String),
    });
  });

  test('GET /api/users/admins is admin-only and omits password_hash', async () => {
    const forbidden = await request(app)
      .get('/api/users/admins')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(forbidden.status).toBe(403);

    const res = await request(app)
      .get('/api/users/admins')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.admins.length).toBeGreaterThanOrEqual(2);
    expect(res.body.admins.every((a) => a.role === 'admin' && !a.password_hash)).toBe(true);
  });
});
