'use strict';

const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const { createUserService } = require('../../src/services/userService');
const { createTestConfig } = require('../helpers/testDb');

describe('UserService (admin user management & user profiles)', () => {
  const adminActor = { id: 1, email: 'admin@kubesoc.local', role: 'admin' };
  const techActor = { id: 3, email: 'tech@kubesoc.local', role: 'technician' };
  const config = createTestConfig();

  test('blocks non-admin from listing or creating users', async () => {
    const userRepository = { findAll: jest.fn(), create: jest.fn() };
    const service = createUserService({ userRepository, config });

    await expect(service.listUsers(techActor)).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      service.createUser(techActor, {
        email: 'new@kubesoc.local',
        fullName: 'New User',
        password: 'Password123!',
        role: 'user',
      })
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  test('rejects duplicate email with 409 and self-demotion/self-disable with 400', async () => {
    const userRepository = {
      findByEmail: jest.fn().mockResolvedValue({ id: 2, email: 'dup@kubesoc.local' }),
      findById: jest.fn().mockResolvedValue({ id: 1, role: 'admin', isActive: true }),
    };
    const service = createUserService({ userRepository, config });

    await expect(
      service.createUser(adminActor, {
        email: 'dup@kubesoc.local',
        fullName: 'Duplicate User',
        password: 'Password123!',
        role: 'technician',
      })
    ).rejects.toMatchObject({ statusCode: 409 });

    await expect(
      service.updateUser(adminActor, '1', { role: 'technician' })
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      service.updateUser(adminActor, '1', { isActive: false })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  test('updates user profile and validates current password before changing password', async () => {
    const currentPwd = `Cur-${crypto.randomBytes(6).toString('hex')}`;
    const newPwd = `New-${crypto.randomBytes(6).toString('hex')}`;
    const currentHash = await bcrypt.hash(currentPwd, config.bcryptRounds);

    const userRepository = {
      findByIdWithHash: jest.fn().mockResolvedValue({
        id: 3,
        email: 'tech@kubesoc.local',
        password_hash: currentHash,
      }),
      update: jest.fn().mockResolvedValue({
        id: 3,
        email: 'tech@kubesoc.local',
        fullName: 'Nadia Cherif',
        role: 'technician',
        department: 'SRE',
      }),
    };
    const service = createUserService({ userRepository, config });

    await expect(
      service.updateProfile(techActor, {
        currentPassword: 'wrong-password',
        newPassword: newPwd,
      })
    ).rejects.toMatchObject({ statusCode: 400 });

    const res = await service.updateProfile(techActor, {
      department: 'SRE',
      currentPassword: currentPwd,
      newPassword: newPwd,
    });

    expect(res.passwordChanged).toBe(true);
    expect(res.profile.department).toBe('SRE');
  });
});
