'use strict';

const { createApp } = require('../../src/app');
const {
  createTestConfig,
  createLogCapture,
  createTestDatabase,
} = require('../helpers/testDb');

describe('Smoke tests (HTTP end-to-end)', () => {
  let baseUrl = process.env.SMOKE_BASE_URL ? process.env.SMOKE_BASE_URL.replace(/\/+$/, '') : '';
  let server = null;
  let db = null;
  let smokeEmail = process.env.SMOKE_EMAIL || '';
  let smokePassword = process.env.SMOKE_PASSWORD || '';

  beforeAll(async () => {
    if (!baseUrl) {
      db = await createTestDatabase();
      const config = createTestConfig({
        appVersion: process.env.APP_VERSION || '1.0.0-smoke',
        deploymentId: process.env.DEPLOYMENT_ID || 'smoke-local',
      });
      const capture = createLogCapture(config);
      const app = createApp({ config, pool: db.pool, logger: capture.logger });

      await new Promise((resolve) => {
        server = app.listen(0, '127.0.0.1', () => {
          const { port } = server.address();
          baseUrl = `http://127.0.0.1:${port}`;
          resolve();
        });
      });

      smokeEmail = db.credentials.adminEmail;
      smokePassword = db.credentials.adminPassword;
    }
  });

  afterAll(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (db) {
      await db.close();
    }
  });

  test('GET /health responds 200 OK', async () => {
    const res = await fetch(`${baseUrl}/health`);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.status).toBe('ok');
  });

  test('GET /ready responds 200 ready with healthy database', async () => {
    const res = await fetch(`${baseUrl}/ready`);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.status).toBe('ready');
    expect(body.checks.database).toBe('ok');
  });

  test('GET /version responds 200 with version metadata', async () => {
    const res = await fetch(`${baseUrl}/version`);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.service).toBe('it-service-desk');
    expect(typeof body.version).toBe('string');
    expect(typeof body.deploymentId).toBe('string');
  });

  test('GET / serves the web frontend HTML', async () => {
    const res = await fetch(`${baseUrl}/`);
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(html).toContain('IT Service Desk');
  });

  test('Protected API rejects unauthenticated access and invalid login', async () => {
    const unauth = await fetch(`${baseUrl}/api/tickets`);
    expect(unauth.status).toBe(401);

    const badLogin = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'invalid@kubesoc.local', password: 'invalid-password' }),
    });
    expect(badLogin.status).toBe(401);
  });

  test('Authenticated smoke journey: login -> list/create ticket -> logout', async () => {
    if (!smokeEmail || !smokePassword) {
      return;
    }

    const loginRes = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: smokeEmail, password: smokePassword }),
    });
    const loginBody = await loginRes.json();

    expect(loginRes.status).toBe(200);
    expect(typeof loginBody.token).toBe('string');

    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginBody.token}`,
    };

    const createRes = await fetch(`${baseUrl}/api/tickets`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: 'Smoke test incident ticket',
        description: 'Vérification fonctionnelle automatisée du cycle de vie ticket.',
      }),
    });
    const createBody = await createRes.json();
    expect(createRes.status).toBe(201);
    expect(createBody.ticket.id).toBeDefined();

    const listRes = await fetch(`${baseUrl}/api/tickets`, { headers });
    const listBody = await listRes.json();
    expect(listRes.status).toBe(200);
    expect(listBody.tickets.some((t) => t.id === createBody.ticket.id)).toBe(true);

    const logoutRes = await fetch(`${baseUrl}/logout`, { method: 'POST', headers });
    expect(logoutRes.status).toBe(200);
  });
});
