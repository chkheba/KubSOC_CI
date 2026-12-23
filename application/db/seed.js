'use strict';

require('dotenv').config();

const bcrypt = require('bcrypt');
const { createPool } = require('../src/db/pool');
const { createLogger } = require('../src/logger/ecsLogger');
const { runMigrations } = require('./migrate');

const DEMO_TICKETS = [
  {
    title: 'Échec du pipeline Jenkins sur la branche main',
    description:
      'Le build Jenkins échoue lors de la phase de construction de l’image Docker depuis le dernier commit.',
    status: 'in_progress',
    priority: 'high',
    category: 'software',
    location: 'Cluster CI/CD — Salle Serveurs A1',
    equipment: 'Jenkins Agent #03',
    authorEmail: 'alice@kubesoc.local',
    assigneeEmail: 'tech@kubesoc.local',
    resolutionStatus: 'none',
  },
  {
    title: 'Latence élevée dans les tableaux de bord Kibana',
    description:
      'Les requêtes de recherche de logs mettent plus de 15 secondes à s’afficher dans Elastic Stack.',
    status: 'open',
    priority: 'medium',
    category: 'network',
    location: 'SOC — Étage 2',
    equipment: 'Cluster Elasticsearch-01',
    authorEmail: 'alice@kubesoc.local',
    assigneeEmail: null,
    resolutionStatus: 'none',
  },
  {
    title: 'Pod Kubernetes en CrashLoopBackOff sur staging',
    description:
      'Le déploiement applicatif sur le namespace staging redémarre en boucle après la mise à jour.',
    status: 'assigned',
    priority: 'critical',
    category: 'software',
    location: 'Cluster K8s Staging',
    equipment: 'Worker Node k8s-stg-02',
    authorEmail: 'bob@kubesoc.local',
    assigneeEmail: 'tech2@kubesoc.local',
    resolutionStatus: 'none',
  },
  {
    title: 'Renouvellement du certificat TLS interne',
    description:
      'Le certificat de l’Ingress interne arrive à expiration dans 14 jours et doit être renouvelé.',
    status: 'resolved',
    priority: 'low',
    category: 'access',
    location: 'DMZ — Ingress Controller',
    equipment: 'Cert-Manager / NGINX Ingress',
    authorEmail: 'bob@kubesoc.local',
    assigneeEmail: 'tech@kubesoc.local',
    resolutionStatus: 'pending_validation',
    resolutionNote: 'Nouveau certificat généré via cert-manager et validé sur l’Ingress staging.',
  },
  {
    title: 'Disque plein sur le nœud worker Kubernetes #2',
    description:
      'La partition /var/lib/containerd atteint 92 % d’occupation et provoque des évictions de pods.',
    status: 'pending',
    priority: 'high',
    category: 'hardware',
    location: 'Datacenter — Baie B4',
    equipment: 'Serveur HPE DL380 #02',
    authorEmail: 'alice@kubesoc.local',
    assigneeEmail: 'tech2@kubesoc.local',
    resolutionStatus: 'none',
  },
];

function validateSeedPassword(value, envVarName) {
  if (!value || value.trim().length < 8 || value.startsWith('CHANGE_ME')) {
    throw new Error(
      `${envVarName} must be set to a valid password (min 8 characters, non-placeholder) before seeding.`
    );
  }
}

async function runSeed(pool, options = {}) {
  const adminPassword = options.adminPassword ?? process.env.DEMO_ADMIN_PASSWORD;
  const userPassword = options.userPassword ?? process.env.DEMO_USER_PASSWORD;
  const techPassword = options.techPassword ?? process.env.DEMO_TECH_PASSWORD ?? userPassword;
  const bcryptRounds = options.bcryptRounds ?? 10;
  const logger = options.logger || null;

  validateSeedPassword(adminPassword, 'DEMO_ADMIN_PASSWORD');
  validateSeedPassword(userPassword, 'DEMO_USER_PASSWORD');
  validateSeedPassword(techPassword, 'DEMO_TECH_PASSWORD');

  const adminHash = await bcrypt.hash(adminPassword, bcryptRounds);
  const techHash = await bcrypt.hash(techPassword, bcryptRounds);
  const userHash = await bcrypt.hash(userPassword, bcryptRounds);

  const demoUsers = [
    {
      email: 'admin@kubesoc.local',
      fullName: 'Admin KubeSOC',
      passwordHash: adminHash,
      role: 'admin',
      department: 'Direction IT & DevSecOps',
      phone: '+33 1 40 00 10 01',
      location: 'Siège — Étage 3',
    },
    {
      email: 'ops-admin@kubesoc.local',
      fullName: 'Karim Benali',
      passwordHash: adminHash,
      role: 'admin',
      department: 'Infrastructure & SRE',
      phone: '+33 1 40 00 10 02',
      location: 'Siège — Étage 3',
    },
    {
      email: 'tech@kubesoc.local',
      fullName: 'Nadia Cherif',
      passwordHash: techHash,
      role: 'technician',
      department: 'Support N2 — Plateforme',
      phone: '+33 1 40 00 20 01',
      location: 'SOC — Étage 2',
    },
    {
      email: 'tech2@kubesoc.local',
      fullName: 'Lucas Moreau',
      passwordHash: techHash,
      role: 'technician',
      department: 'Support N2 — Systèmes & Réseaux',
      phone: '+33 1 40 00 20 02',
      location: 'Datacenter — Bâtiment B',
    },
    {
      email: 'alice@kubesoc.local',
      fullName: 'Alice Martin',
      passwordHash: userHash,
      role: 'user',
      department: 'Ingénierie Applicative',
      phone: '+33 1 40 00 30 01',
      location: 'Open Space — Étage 1',
    },
    {
      email: 'bob@kubesoc.local',
      fullName: 'Bob Dupont',
      passwordHash: userHash,
      role: 'user',
      department: 'Qualité & Sécurité',
      phone: '+33 1 40 00 30 02',
      location: 'Open Space — Étage 1',
    },
  ];

  const userIdsByEmail = new Map();

  for (const user of demoUsers) {
    await pool.query(
      `INSERT INTO users (email, full_name, password_hash, role, department, phone, location)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (email) DO NOTHING`,
      [
        user.email,
        user.fullName,
        user.passwordHash,
        user.role,
        user.department,
        user.phone,
        user.location,
      ]
    );

    await pool.query(
      `UPDATE users
       SET department = COALESCE(department, $1),
           phone = COALESCE(phone, $2),
           location = COALESCE(location, $3)
       WHERE email = $4`,
      [user.department, user.phone, user.location, user.email]
    );

    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [user.email]);
    userIdsByEmail.set(user.email, existing.rows[0].id);
  }

  const countResult = await pool.query('SELECT COUNT(*)::int AS count FROM tickets');
  let insertedTickets = 0;

  if (countResult.rows[0].count === 0) {
    for (const ticket of DEMO_TICKETS) {
      const createdBy = userIdsByEmail.get(ticket.authorEmail);
      const assignedTo = ticket.assigneeEmail ? userIdsByEmail.get(ticket.assigneeEmail) : null;
      const submittedBy =
        ticket.resolutionStatus === 'pending_validation' ? assignedTo : null;

      await pool.query(
        `INSERT INTO tickets (
           title, description, status, priority, category,
           location, equipment, created_by, assigned_to,
           resolution_status, resolution_note, resolution_submitted_by, resolution_submitted_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, ${
           submittedBy ? 'NOW()' : 'NULL'
         })`,
        [
          ticket.title,
          ticket.description,
          ticket.status,
          ticket.priority,
          ticket.category,
          ticket.location,
          ticket.equipment,
          createdBy,
          assignedTo,
          ticket.resolutionStatus || 'none',
          ticket.resolutionNote || null,
          submittedBy,
        ]
      );
      insertedTickets += 1;
    }
  } else {
    // Non-destructive backfill for existing demo rows upgraded from v1/v2
    for (const ticket of DEMO_TICKETS) {
      const assignedTo = ticket.assigneeEmail ? userIdsByEmail.get(ticket.assigneeEmail) : null;
      await pool.query(
        `UPDATE tickets
         SET category = CASE WHEN category = 'other' THEN $1 ELSE category END,
             location = COALESCE(location, $2),
             equipment = COALESCE(equipment, $3),
             assigned_to = COALESCE(assigned_to, $4)
         WHERE title = $5`,
        [ticket.category, ticket.location, ticket.equipment, assignedTo, ticket.title]
      );
    }
  }

  const adminId = userIdsByEmail.get('admin@kubesoc.local');
  const techId = userIdsByEmail.get('tech@kubesoc.local');
  const firstTicketRes = await pool.query('SELECT id, created_by FROM tickets ORDER BY id ASC LIMIT 1');
  const firstTicket = firstTicketRes.rows[0];

  if (firstTicket) {
    const historyCount = await pool.query('SELECT COUNT(*)::int AS count FROM ticket_history');
    if (historyCount.rows[0].count === 0) {
      const allTickets = await pool.query(
        'SELECT id, created_by, status, priority, category FROM tickets ORDER BY id ASC'
      );
      for (const row of allTickets.rows) {
        await pool.query(
          `INSERT INTO ticket_history (ticket_id, actor_id, action, field_name, old_value, new_value)
           VALUES ($1, $2, 'created', NULL, NULL, $3)`,
          [row.id, row.created_by, `${row.status} / ${row.priority} / ${row.category}`]
        );
      }
    }

    const commentCount = await pool.query('SELECT COUNT(*)::int AS count FROM ticket_comments');
    if (commentCount.rows[0].count === 0) {
      await pool.query(
        `INSERT INTO ticket_comments (ticket_id, author_id, body)
         VALUES ($1, $2, $3)`,
        [
          firstTicket.id,
          techId,
          'Prise en charge en cours : analyse des logs du runner Jenkins et de la connectivité au registre.',
        ]
      );
    }

    const activityCount = await pool.query('SELECT COUNT(*)::int AS count FROM activity_logs');
    if (activityCount.rows[0].count === 0) {
      await pool.query(
        `INSERT INTO activity_logs (actor_id, action, entity_type, entity_id, summary, details)
         VALUES ($1, 'ticket_assigned', 'ticket', $2, $3, $4)`,
        [
          adminId,
          firstTicket.id,
          `Ticket #${firstTicket.id} assigné à Nadia Cherif`,
          JSON.stringify({ assignedTo: techId }),
        ]
      );
    }

    const notifCount = await pool.query('SELECT COUNT(*)::int AS count FROM notifications');
    if (notifCount.rows[0].count === 0) {
      await pool.query(
        `INSERT INTO notifications (user_id, type, title, message, ticket_id)
         VALUES ($1, 'ticket_assigned', $2, $3, $4)`,
        [
          techId,
          `Ticket #${firstTicket.id} assigné`,
          `Le ticket #${firstTicket.id} vous a été affecté pour traitement.`,
          firstTicket.id,
        ]
      );
    }
  }

  if (logger) {
    logger.info(
      { labels: { seeded_users: demoUsers.length, seeded_tickets: insertedTickets } },
      'Demo data seed completed'
    );
  }

  return { users: demoUsers.length, tickets: insertedTickets };
}

async function main() {
  const logger = createLogger({
    level: process.env.LOG_LEVEL || 'info',
    appVersion: process.env.APP_VERSION || '0.0.0-dev',
    deploymentId: process.env.DEPLOYMENT_ID || 'local',
    nodeEnv: process.env.NODE_ENV || 'development',
  });

  if (!process.env.DATABASE_URL) {
    logger.error('DATABASE_URL environment variable is required to seed the database');
    process.exit(1);
  }

  const pool = createPool(process.env.DATABASE_URL);

  try {
    await runMigrations(pool, { logger });
    await runSeed(pool, { logger });
  } catch (err) {
    logger.error({ error: { message: err.message } }, 'Database seed failed');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main();
}

module.exports = { runSeed, DEMO_TICKETS };
