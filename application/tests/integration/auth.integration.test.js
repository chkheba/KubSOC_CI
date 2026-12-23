'use strict';

const request = require('supertest');
const { createApp } = require('../../src/app');
const {
  createTestConfig,
  createLogCapture,
  createTestDatabase,
} = require('../helpers/testDb');

describe('Authentication integration (/login, /logout, /api/auth/me)', () => {
  let db;
  let app;
  let logCapture;

  beforeAll(async () => {
    db = await createTestDatabase();
    const config = createTestConfig();
    logCapture = createLogCapture(config);
    app = createApp({ config, pool: db.pool, logger: logCapture.logger });
  });

  beforeEach(() => {
    logCapture.clear();
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  test('POST /login succeeds with valid credentials, emits ECS auth log, and never logs secrets', async () => {
    const res = await request(app).post('/login').send({
      email: db.credentials.aliceEmail,
      password: db.credentials.userPassword,
    });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toEqual({
      id: expect.any(Number),
      email: db.credentials.aliceEmail,
      fullName: 'Alice Martin',
      role: 'user',
    });

    const authLog = logCapture.entries.find(
      (entry) => entry.event && entry.event.action === 'user_login'
    );
    expect(authLog).toBeDefined();
    expect(authLog.event.outcome).toBe('success');
    expect(authLog.event.category).toEqual(['authentication']);
    expect(authLog.user.email).toBe(db.credentials.aliceEmail);

    const rawLogs = logCapture.rawLines.join('\n');
    expect(rawLogs).not.toContain(db.credentials.userPassword);
    expect(rawLogs).not.toContain(res.body.token);
  });

  test('POST /login fails with 401 on wrong password and emits ECS failure log', async () => {
    const wrongPassword = 'Wrong-Password-Not-Logged-123';
    const res = await request(app).post('/login').send({
      email: db.credentials.aliceEmail,
      password: wrongPassword,
    });

    expect(res.status).toBe(401);
    expect(res.body.token).toBeUndefined();

    const authLog = logCapture.entries.find(
      (entry) => entry.event && entry.event.action === 'user_login'
    );
    expect(authLog).toBeDefined();
    expect(authLog.event.outcome).toBe('failure');
    expect(logCapture.rawLines.join('\n')).not.toContain(wrongPassword);
  });

  test('POST /login returns 400 when payload is incomplete', async () => {
    const res = await request(app).post('/login').send({ email: db.credentials.aliceEmail });
    expect(res.status).toBe(400);
  });

  test('GET /api/auth/me returns user profile with valid token and 401 without token', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const deniedLog = logCapture.entries.find(
      (entry) => entry.event && entry.event.action === 'access_denied'
    );
    expect(deniedLog).toBeDefined();
    expect(deniedLog.http.response.status_code).toBe(401);

    const login = await request(app).post('/login').send({
      email: db.credentials.adminEmail,
      password: db.credentials.adminPassword,
    });

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`);

    expect(me.status).toBe(200);
    expect(me.body.user.role).toBe('admin');
  });

  test('POST /logout logs ECS user_logout event for authenticated user', async () => {
    const login = await request(app).post('/login').send({
      email: db.credentials.aliceEmail,
      password: db.credentials.userPassword,
    });

    logCapture.clear();

    const res = await request(app)
      .post('/logout')
      .set('Authorization', `Bearer ${login.body.token}`);

    expect(res.status).toBe(200);

    const logoutLog = logCapture.entries.find(
      (entry) => entry.event && entry.event.action === 'user_logout'
    );
    expect(logoutLog).toBeDefined();
    expect(logoutLog.event.outcome).toBe('success');
    expect(logoutLog.event.type).toEqual(['end']);
  });
});
