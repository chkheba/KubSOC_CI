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
    authorEmail: 'alice@kubesoc.local',
  },
  {
    title: 'Latence élevée dans les tableaux de bord Kibana',
    description:
      'Les requêtes de recherche de logs mettent plus de 15 secondes à s’afficher dans Elastic Stack.',
    status: 'open',
    priority: 'medium',
    authorEmail: 'alice@kubesoc.local',
  },
  {
    title: 'Pod Kubernetes en CrashLoopBackOff sur staging',
    description:
      'Le déploiement applicatif sur le namespace staging redémarre en boucle après la mise à jour.',
    status: 'open',
    priority: 'critical',
    authorEmail: 'bob@kubesoc.local',
  },
  {
    title: 'Renouvellement du certificat TLS interne',
    description:
      'Le certificat de l’Ingress interne arrive à expiration dans 14 jours et doit être renouvelé.',
    status: 'resolved',
    priority: 'low',
    authorEmail: 'bob@kubesoc.local',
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
  const bcryptRounds = options.bcryptRounds ?? 10;
  const logger = options.logger || null;

  validateSeedPassword(adminPassword, 'DEMO_ADMIN_PASSWORD');
  validateSeedPassword(userPassword, 'DEMO_USER_PASSWORD');

  const adminHash = await bcrypt.hash(adminPassword, bcryptRounds);
  const userHash = await bcrypt.hash(userPassword, bcryptRounds);

  const demoUsers = [
    {
      email: 'admin@kubesoc.local',
      fullName: 'Admin KubeSOC',
      passwordHash: adminHash,
      role: 'admin',
    },
    {
      email: 'alice@kubesoc.local',
      fullName: 'Alice Martin',
      passwordHash: userHash,
      role: 'user',
    },
    {
      email: 'bob@kubesoc.local',
      fullName: 'Bob Dupont',
      passwordHash: userHash,
      role: 'user',
    },
  ];

  const userIdsByEmail = new Map();

  for (const user of demoUsers) {
    await pool.query(
      `INSERT INTO users (email, full_name, password_hash, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO NOTHING`,
      [user.email, user.fullName, user.passwordHash, user.role]
    );

    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [user.email]);
    userIdsByEmail.set(user.email, existing.rows[0].id);
  }

  const countResult = await pool.query('SELECT COUNT(*)::int AS count FROM tickets');
  let insertedTickets = 0;

  if (countResult.rows[0].count === 0) {
    for (const ticket of DEMO_TICKETS) {
      const createdBy = userIdsByEmail.get(ticket.authorEmail);
      await pool.query(
        `INSERT INTO tickets (title, description, status, priority, created_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [ticket.title, ticket.description, ticket.status, ticket.priority, createdBy]
      );
      insertedTickets += 1;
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
