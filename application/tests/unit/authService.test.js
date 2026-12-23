'use strict';

const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const { createAuthService } = require('../../src/services/authService');
const { createTestConfig } = require('../helpers/testDb');

describe('AuthService', () => {
  const plainPassword = `Pwd-${crypto.randomBytes(6).toString('hex')}`;
  let passwordHash;
  let config;

  beforeAll(async () => {
    config = createTestConfig();
    passwordHash = await bcrypt.hash(plainPassword, config.bcryptRounds);
  });

  test('authenticates valid credentials and returns signed JWT without password_hash', async () => {
    const userRepository = {
      findByEmail: jest.fn().mockResolvedValue({
        id: 7,
        email: 'admin@kubesoc.local',
        full_name: 'Admin KubeSOC',
        password_hash: passwordHash,
        role: 'admin',
      }),
    };

    const authService = createAuthService({ userRepository, config });
    const result = await authService.login({
      email: '  ADMIN@KubeSOC.local ',
      password: plainPassword,
    });

    expect(result.authenticated).toBe(true);
    expect(typeof result.token).toBe('string');
    expect(result.user).toEqual({
      id: 7,
      email: 'admin@kubesoc.local',
      fullName: 'Admin KubeSOC',
      role: 'admin',
    });
    expect(result.user.password_hash).toBeUndefined();

    const verified = authService.verifyToken(result.token);
    expect(verified.sub).toBe('7');
    expect(verified.role).toBe('admin');
  });

  test('rejects invalid password', async () => {
    const userRepository = {
      findByEmail: jest.fn().mockResolvedValue({
        id: 7,
        email: 'admin@kubesoc.local',
        full_name: 'Admin KubeSOC',
        password_hash: passwordHash,
        role: 'admin',
      }),
    };

    const authService = createAuthService({ userRepository, config });
    const result = await authService.login({
      email: 'admin@kubesoc.local',
      password: 'wrong-password',
    });

    expect(result.authenticated).toBe(false);
    expect(result.reason).toBe('invalid_credentials');
  });

  test('rejects unknown email safely', async () => {
    const userRepository = {
      findByEmail: jest.fn().mockResolvedValue(null),
    };

    const authService = createAuthService({ userRepository, config });
    const result = await authService.login({
      email: 'unknown@kubesoc.local',
      password: plainPassword,
    });

    expect(result.authenticated).toBe(false);
  });

  test('throws 400 AppError when email or password is missing', async () => {
    const userRepository = { findByEmail: jest.fn() };
    const authService = createAuthService({ userRepository, config });

    await expect(authService.login({ email: '', password: '' })).rejects.toMatchObject({
      statusCode: 400,
    });
  });
});
