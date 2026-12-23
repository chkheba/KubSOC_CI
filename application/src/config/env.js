'use strict';

const dotenv = require('dotenv');

function loadConfig(env = process.env, options = {}) {
  const { loadDotenv = false, requireDatabase = true } = options;

  if (loadDotenv) {
    dotenv.config();
  }

  const rawPort = env.PORT !== undefined && env.PORT !== '' ? env.PORT : '3000';
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT value: "${rawPort}"`);
  }

  const rawRounds = env.BCRYPT_ROUNDS !== undefined && env.BCRYPT_ROUNDS !== '' ? env.BCRYPT_ROUNDS : '10';
  const bcryptRounds = Number(rawRounds);
  if (!Number.isInteger(bcryptRounds) || bcryptRounds < 4 || bcryptRounds > 15) {
    throw new Error(`Invalid BCRYPT_ROUNDS value: "${rawRounds}"`);
  }

  const jwtSecret = typeof env.JWT_SECRET === 'string' ? env.JWT_SECRET.trim() : '';
  if (!jwtSecret) {
    throw new Error('Missing required environment variable: JWT_SECRET');
  }

  const databaseUrl = typeof env.DATABASE_URL === 'string' ? env.DATABASE_URL.trim() : '';
  if (requireDatabase && !databaseUrl) {
    throw new Error('Missing required environment variable: DATABASE_URL');
  }

  return Object.freeze({
    port,
    host: env.HOST || '0.0.0.0',
    nodeEnv: env.NODE_ENV || 'development',
    logLevel: env.LOG_LEVEL || 'info',
    databaseUrl,
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN || '8h',
    appVersion: env.APP_VERSION || '0.0.0-dev',
    deploymentId: env.DEPLOYMENT_ID || 'local',
    bcryptRounds,
  });
}

module.exports = { loadConfig };
