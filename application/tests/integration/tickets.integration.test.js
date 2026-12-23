'use strict';

const request = require('supertest');
const { createApp } = require('../../src/app');
const {
  createTestConfig,
  createLogCapture,
  createTestDatabase,
} = require('../helpers/testDb');

describe('Tickets API, comments, history & RBAC integration (/api/tickets)', () => {
  let db;
  let app;
  let logCapture;
  let adminToken;
  let aliceToken;
  let bobToken;
  let adminUserId;
  let aliceUserId;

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
    adminUserId = adminRes.body.user.id;
    aliceToken = aliceRes.body.token;
    aliceUserId = aliceRes.body.user.id;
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

  test('regular user can create a categorized ticket with default status and priority', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Erreur de connexion Elasticsearch',
        description: 'Les agents Filebeat ne parviennent plus à pousser les journaux.',
        category: 'network',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.ticket).toMatchObject({
      title: 'Erreur de connexion Elasticsearch',
      status: 'open',
      priority: 'medium',
      category: 'network',
      authorEmail: db.credentials.aliceEmail,
    });
  });

  test('regular user cannot view or comment on another user ticket (403 + ECS access_denied)', async () => {
    const bobList = await request(app)
      .get('/api/tickets')
      .set('Authorization', `Bearer ${bobToken}`);
    const bobTicketId = bobList.body.tickets[0].id;

    logCapture.clear();

    const forbiddenView = await request(app)
      .get(`/api/tickets/${bobTicketId}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(forbiddenView.status).toBe(403);

    const forbiddenComment = await request(app)
      .post(`/api/tickets/${bobTicketId}/comments`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ body: 'Tentative non autorisée' });
    expect(forbiddenComment.status).toBe(403);

    const deniedEvents = logCapture.entries.filter(
      (entry) => entry.event && entry.event.action === 'access_denied'
    );
    expect(deniedEvents.length).toBeGreaterThanOrEqual(2);
  });

  test('regular user cannot update ticket status, priority, category or assignment', async () => {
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

  test('admin can update status, priority, category, assign to admin, and history + comments work', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Panne VPN interne',
        description: 'Impossible d’établir le tunnel VPN vers le cluster staging.',
        category: 'access',
      });
    const ticketId = createRes.body.ticket.id;

    const badAssign = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedTo: aliceUserId });
    expect(badAssign.status).toBe(400);

    const patchRes = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'in_progress',
        priority: 'high',
        category: 'network',
        assignedTo: adminUserId,
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.ticket).toMatchObject({
      status: 'in_progress',
      priority: 'high',
      category: 'network',
      assignedTo: adminUserId,
    });

    const userComment = await request(app)
      .post(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ body: 'Le problème survient depuis 09h30.' });
    expect(userComment.status).toBe(201);
    expect(userComment.body.comment.authorRole).toBe('user');

    const adminComment = await request(app)
      .post(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ body: 'Passerelle VPN redémarrée, merci de vérifier.' });
    expect(adminComment.status).toBe(201);
    expect(adminComment.body.comment.authorRole).toBe('admin');

    const detailRes = await request(app)
      .get(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${aliceToken}`);

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.ticket.id).toBe(ticketId);
    expect(detailRes.body.comments).toHaveLength(2);
    expect(detailRes.body.history.length).toBeGreaterThanOrEqual(5);
    expect(detailRes.body.history.some((h) => h.action === 'assigned')).toBe(true);
    expect(detailRes.body.history.some((h) => h.action === 'status_changed')).toBe(true);
    expect(detailRes.body.history.some((h) => h.action === 'comment_added')).toBe(true);
  });

  test('supports search, category, status and priority query filtering', async () => {
    const filtered = await request(app)
      .get('/api/tickets?category=network&search=VPN')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(filtered.status).toBe(200);
    expect(filtered.body.tickets.length).toBeGreaterThanOrEqual(1);
    expect(filtered.body.tickets.every((t) => t.category === 'network')).toBe(true);

    const invalidCat = await request(app)
      .get('/api/tickets?category=unknown')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invalidCat.status).toBe(400);

    const notFound = await request(app)
      .patch('/api/tickets/999999')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'closed' });
    expect(notFound.status).toBe(404);
  });
});
