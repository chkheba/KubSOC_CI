'use strict';

const request = require('supertest');
const { createApp } = require('../../src/app');
const {
  createTestConfig,
  createLogCapture,
  createTestDatabase,
} = require('../helpers/testDb');

describe('Tickets API & RBAC integration (/api/tickets)', () => {
  let db;
  let app;
  let logCapture;
  let adminToken;
  let aliceToken;
  let bobToken;

  beforeAll(async () => {
    db = await createTestDatabase();
    const config = createTestConfig();
    logCapture = createLogCapture(config);
    app = createApp({ config, pool: db.pool, logger: logCapture.logger });

    const [adminRes, aliceRes, bobRes] = await Promise.all([
      request(app)
        .post('/login')
        .send({ email: db.credentials.adminEmail, password: db.credentials.adminPassword }),
      request(app)
        .post('/login')
        .send({ email: db.credentials.aliceEmail, password: db.credentials.userPassword }),
      request(app)
        .post('/login')
        .send({ email: db.credentials.bobEmail, password: db.credentials.userPassword }),
    ]);

    adminToken = adminRes.body.token;
    aliceToken = aliceRes.body.token;
    bobToken = bobRes.body.token;
  });

  beforeEach(() => {
    logCapture.clear();
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  test('denies unauthenticated access to /api/tickets with 401', async () => {
    const res = await request(app).get('/api/tickets');
    expect(res.status).toBe(401);

    const denied = logCapture.entries.find(
      (entry) => entry.event && entry.event.action === 'access_denied'
    );
    expect(denied).toBeDefined();
  });

  test('regular user sees only their own tickets while admin sees all tickets', async () => {
    const aliceList = await request(app)
      .get('/api/tickets')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(aliceList.status).toBe(200);
    expect(aliceList.body.tickets.length).toBeGreaterThanOrEqual(2);
    expect(
      aliceList.body.tickets.every((ticket) => ticket.authorEmail === db.credentials.aliceEmail)
    ).toBe(true);

    const adminList = await request(app)
      .get('/api/tickets')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.tickets.length).toBeGreaterThan(aliceList.body.tickets.length);
  });

  test('regular user can create a ticket with default open status and medium priority', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Erreur de connexion Elasticsearch',
        description: 'Les agents Filebeat ne parviennent plus à pousser les journaux.',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.ticket).toMatchObject({
      title: 'Erreur de connexion Elasticsearch',
      status: 'open',
      priority: 'medium',
      authorEmail: db.credentials.aliceEmail,
    });
  });

  test('regular user cannot view another user ticket (403 + ECS access_denied)', async () => {
    const bobList = await request(app)
      .get('/api/tickets')
      .set('Authorization', `Bearer ${bobToken}`);
    const bobTicketId = bobList.body.tickets[0].id;

    logCapture.clear();

    const forbidden = await request(app)
      .get(`/api/tickets/${bobTicketId}`)
      .set('Authorization', `Bearer ${aliceToken}`);

    expect(forbidden.status).toBe(403);

    const denied = logCapture.entries.find(
      (entry) => entry.event && entry.event.action === 'access_denied'
    );
    expect(denied).toBeDefined();
    expect(denied.http.response.status_code).toBe(403);
    expect(denied.user.email).toBe(db.credentials.aliceEmail);
  });

  test('regular user cannot update ticket status or priority (403 + ECS access_denied)', async () => {
    const aliceList = await request(app)
      .get('/api/tickets')
      .set('Authorization', `Bearer ${aliceToken}`);
    const ticketId = aliceList.body.tickets[0].id;

    logCapture.clear();

    const res = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ status: 'closed', priority: 'critical' });

    expect(res.status).toBe(403);

    const denied = logCapture.entries.find(
      (entry) => entry.event && entry.event.action === 'access_denied'
    );
    expect(denied).toBeDefined();
    expect(denied.http.response.status_code).toBe(403);
  });

  test('admin can update ticket status and priority and changes persist', async () => {
    const adminList = await request(app)
      .get('/api/tickets')
      .set('Authorization', `Bearer ${adminToken}`);
    const target = adminList.body.tickets[0];

    const patchRes = await request(app)
      .patch(`/api/tickets/${target.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'resolved', priority: 'critical' });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.ticket.status).toBe('resolved');
    expect(patchRes.body.ticket.priority).toBe('critical');

    const getRes = await request(app)
      .get(`/api/tickets/${target.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(getRes.status).toBe(200);
    expect(getRes.body.ticket.status).toBe('resolved');
    expect(getRes.body.ticket.priority).toBe('critical');
  });

  test('supports status and priority query filtering and validates invalid inputs', async () => {
    const filtered = await request(app)
      .get('/api/tickets?status=resolved&priority=critical')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(filtered.status).toBe(200);
    expect(
      filtered.body.tickets.every(
        (ticket) => ticket.status === 'resolved' && ticket.priority === 'critical'
      )
    ).toBe(true);

    const invalidFilter = await request(app)
      .get('/api/tickets?status=unknown')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invalidFilter.status).toBe(400);

    const notFound = await request(app)
      .patch('/api/tickets/999999')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'closed' });
    expect(notFound.status).toBe(404);
  });
});
