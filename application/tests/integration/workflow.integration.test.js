'use strict';

const crypto = require('node:crypto');
const request = require('supertest');
const { createApp } = require('../../src/app');
const {
  createTestConfig,
  createLogCapture,
  createTestDatabase,
} = require('../helpers/testDb');

describe('P0/P1/P2 end-to-end workflow integration (3 roles, resolution review, users, notifications, profiles)', () => {
  let db;
  let app;
  let logCapture;
  let adminToken;
  let techToken;
  let techUserId;
  let aliceToken;
  let bobToken;

  beforeAll(async () => {
    db = await createTestDatabase();
    const config = createTestConfig();
    logCapture = createLogCapture(config);
    app = createApp({ config, pool: db.pool, logger: logCapture.logger });

    const [adminRes, techRes, aliceRes, bobRes] = await Promise.all([
      request(app)
        .post('/login')
        .send({ email: db.credentials.adminEmail, password: db.credentials.adminPassword }),
      request(app)
        .post('/login')
        .send({ email: db.credentials.techEmail, password: db.credentials.techPassword }),
      request(app)
        .post('/login')
        .send({ email: db.credentials.aliceEmail, password: db.credentials.userPassword }),
      request(app)
        .post('/login')
        .send({ email: db.credentials.bobEmail, password: db.credentials.userPassword }),
    ]);

    adminToken = adminRes.body.token;
    techToken = techRes.body.token;
    techUserId = techRes.body.user.id;
    aliceToken = aliceRes.body.token;
    bobToken = bobRes.body.token;
  });

  beforeEach(() => {
    logCapture.clear();
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  test('P0: full ticket lifecycle open -> assigned -> in_progress -> pending -> resolved -> rejected -> approved (closed) with notifications', async () => {
    // 1. User creates incident with location & equipment (P2)
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Switch cœur de réseau instable',
        description: 'Pertes de paquets répétées sur la liaison vers le cluster Kubernetes.',
        category: 'network',
        location: 'Salle Serveurs B2',
        equipment: 'Switch Core-01',
      });
    expect(createRes.status).toBe(201);
    const ticketId = createRes.body.ticket.id;
    expect(createRes.body.ticket).toMatchObject({
      status: 'open',
      location: 'Salle Serveurs B2',
      equipment: 'Switch Core-01',
    });

    // User can edit their own ticket while still open (P1)
    const userEditOpen = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ equipment: 'Switch Core-01 (Port 24)' });
    expect(userEditOpen.status).toBe(200);
    expect(userEditOpen.body.ticket.equipment).toBe('Switch Core-01 (Port 24)');

    // Technician cannot access unassigned ticket of another user
    const techForbidden = await request(app)
      .get(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(techForbidden.status).toBe(403);

    // 2. Admin assigns ticket to technician -> auto-transitions open -> assigned + notifies tech
    const assignRes = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedTo: techUserId, priority: 'high' });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.ticket.status).toBe('assigned');
    expect(assignRes.body.ticket.assignedTo).toBe(techUserId);

    // User can no longer edit ticket once assigned
    const userEditLocked = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ title: 'Modification tardive' });
    expect(userEditLocked.status).toBe(400);

    // Technician receives internal notification (P2)
    const techNotifs = await request(app)
      .get('/api/notifications?unreadOnly=true')
      .set('Authorization', `Bearer ${techToken}`);
    expect(techNotifs.status).toBe(200);
    expect(techNotifs.body.unreadCount).toBeGreaterThanOrEqual(1);
    expect(
      techNotifs.body.notifications.some((n) => n.ticketId === ticketId && n.type === 'ticket_assigned')
    ).toBe(true);

    // 3. Technician transitions assigned -> in_progress -> pending -> in_progress
    const toProgress = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'in_progress' });
    expect(toProgress.status).toBe(200);
    expect(toProgress.body.ticket.status).toBe('in_progress');

    const toPending = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'pending' });
    expect(toPending.status).toBe(200);
    expect(toPending.body.ticket.status).toBe('pending');

    // Technician cannot bypass validation to close directly
    const techDirectClose = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'closed' });
    expect(techDirectClose.status).toBe(403);

    // 4. Technician submits resolution -> resolved + pending_validation
    const submitRes = await request(app)
      .post(`/api/tickets/${ticketId}/resolution`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ resolutionNote: 'Remplacement du transceiver SFP+ défectueux sur le port 24.' });
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.ticket.status).toBe('resolved');
    expect(submitRes.body.ticket.resolutionStatus).toBe('pending_validation');

    // Technician cannot self-approve resolution
    const techReviewDenied = await request(app)
      .post(`/api/tickets/${ticketId}/resolution/review`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ decision: 'approve' });
    expect(techReviewDenied.status).toBe(403);

    // 5. Admin rejects first resolution -> returns to in_progress + rejected
    const rejectRes = await request(app)
      .post(`/api/tickets/${ticketId}/resolution/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'reject', reviewNote: 'Merci de confirmer les tests de débit 10G.' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.ticket.status).toBe('in_progress');
    expect(rejectRes.body.ticket.resolutionStatus).toBe('rejected');

    // 6. Technician resubmits and Admin approves -> closed + approved
    const resubmitRes = await request(app)
      .post(`/api/tickets/${ticketId}/resolution`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({
        resolutionNote: 'Transceiver remplacé et test iperf3 validé à 9.8 Gbps sans perte.',
      });
    expect(resubmitRes.status).toBe(200);

    const approveRes = await request(app)
      .post(`/api/tickets/${ticketId}/resolution/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approve', reviewNote: 'Validé après contrôle Grafana.' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.ticket.status).toBe('closed');
    expect(approveRes.body.ticket.resolutionStatus).toBe('approved');
  });

  test('P0: admin user management (create, role change, disable blocks login) & RBAC', async () => {
    // Non-admin blocked
    const techUsersDenied = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${techToken}`);
    expect(techUsersDenied.status).toBe(403);

    const tempPassword = `Tmp-${crypto.randomBytes(6).toString('hex')}`;
    const createUserRes = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: 'claire@kubesoc.local',
        fullName: 'Claire Petit',
        password: tempPassword,
        role: 'technician',
        department: 'Support N2',
      });
    expect(createUserRes.status).toBe(201);
    const createdId = createUserRes.body.user.id;
    expect(createUserRes.body.user.password_hash).toBeUndefined();

    // Ensure password never appeared in ECS logs
    expect(logCapture.rawLines.join('\n')).not.toContain(tempPassword);

    // Can login initially
    const loginOk = await request(app)
      .post('/login')
      .send({ email: 'claire@kubesoc.local', password: tempPassword });
    expect(loginOk.status).toBe(200);

    // Admin disables user -> login now fails with 401
    const disableRes = await request(app)
      .patch(`/api/users/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.user.isActive).toBe(false);

    const loginDisabled = await request(app)
      .post('/login')
      .send({ email: 'claire@kubesoc.local', password: tempPassword });
    expect(loginDisabled.status).toBe(401);
  });

  test('P1: sorting, role-scoped dashboard, and admin-only controlled ticket deletion', async () => {
    const sorted = await request(app)
      .get('/api/tickets?sortBy=priority&sortDir=desc')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sorted.status).toBe(200);
    expect(sorted.body.tickets[0].priority).toBe('critical');

    const techDash = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${techToken}`);
    expect(techDash.status).toBe(200);
    expect(techDash.body.role).toBe('technician');
    expect(techDash.body.byStatus).toHaveProperty('assigned');
    expect(techDash.body.byStatus).toHaveProperty('pending');

    // Create throwaway ticket to test deletion RBAC
    const created = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        title: 'Ticket temporaire à supprimer',
        description: 'Créé pour vérifier les autorisations de suppression.',
      });
    const delId = created.body.ticket.id;

    const userDel = await request(app)
      .delete(`/api/tickets/${delId}`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(userDel.status).toBe(403);

    const techDel = await request(app)
      .delete(`/api/tickets/${delId}`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(techDel.status).toBe(403);

    const adminDel = await request(app)
      .delete(`/api/tickets/${delId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminDel.status).toBe(200);
    expect(adminDel.body.deletedId).toBe(delId);
  });

  test('P2: profile update + password change + notification mark read / read-all', async () => {
    const newPassword = `NewPwd-${crypto.randomBytes(6).toString('hex')}`;

    const profileUpdate = await request(app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        department: 'Sécurité SOC',
        phone: '+33 1 40 00 99 99',
        location: 'Bâtiment C — Bureau 402',
        currentPassword: db.credentials.userPassword,
        newPassword,
      });
    expect(profileUpdate.status).toBe(200);
    expect(profileUpdate.body.profile).toMatchObject({
      department: 'Sécurité SOC',
      location: 'Bâtiment C — Bureau 402',
      role: 'user',
    });

    // Verify password never leaked into ECS logs
    expect(logCapture.rawLines.join('\n')).not.toContain(newPassword);

    // Login works with new password
    const newLogin = await request(app)
      .post('/login')
      .send({ email: db.credentials.bobEmail, password: newPassword });
    expect(newLogin.status).toBe(200);

    // Notifications read & read-all
    const notifsRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${techToken}`);
    expect(notifsRes.status).toBe(200);
    if (notifsRes.body.notifications.length > 0) {
      const firstId = notifsRes.body.notifications[0].id;
      const markOne = await request(app)
        .patch(`/api/notifications/${firstId}/read`)
        .set('Authorization', `Bearer ${techToken}`);
      expect(markOne.status).toBe(200);
    }

    const markAll = await request(app)
      .post('/api/notifications/read-all')
      .set('Authorization', `Bearer ${techToken}`);
    expect(markAll.status).toBe(200);
    expect(markAll.body.unreadCount).toBe(0);
  });
});
