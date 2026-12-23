'use strict';

const crypto = require('node:crypto');
const { loadConfig } = require('../../src/config/env');

describe('Configuration environment loader (env.js)', () => {
  const sampleSecret = crypto.randomBytes(32).toString('hex');

  test('loads defaults for host, port, version and deploymentId', () => {
    const config = loadConfig({
      JWT_SECRET: sampleSecret,
      DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
    });

    expect(config.port).toBe(3000);
    expect(config.host).toBe('0.0.0.0');
    expect(config.appVersion).toBe('0.0.0-dev');
    expect(config.deploymentId).toBe('local');
    expect(config.jwtSecret).toBe(sampleSecret);
  });

  test('reads APP_VERSION, DEPLOYMENT_ID, PORT and HOST from env', () => {
    const config = loadConfig({
      PORT: '3000',
      HOST: '0.0.0.0',
      JWT_SECRET: sampleSecret,
      DATABASE_URL: 'postgres://user:pass@pg:5432/itsd',
      APP_VERSION: '2.1.0',
      DEPLOYMENT_ID: 'jenkins-build-88',
    });

    expect(config.appVersion).toBe('2.1.0');
    expect(config.deploymentId).toBe('jenkins-build-88');
  });

  test('throws when JWT_SECRET is missing', () => {
    expect(() =>
      loadConfig({
        DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
      })
    ).toThrow('JWT_SECRET');
  });

  test('throws when DATABASE_URL is missing and required', () => {
    expect(() =>
      loadConfig({
        JWT_SECRET: sampleSecret,
      })
    ).toThrow('DATABASE_URL');
  });

  test('throws on invalid PORT value', () => {
    expect(() =>
      loadConfig({
        PORT: 'not-a-port',
        JWT_SECRET: sampleSecret,
        DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
      })
    ).toThrow('Invalid PORT');
  });
});
