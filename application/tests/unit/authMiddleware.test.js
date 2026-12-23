'use strict';

const { createAuthenticate } = require('../../src/middleware/authenticate');
const { createAuthorize } = require('../../src/middleware/authorize');
const { createLogCapture } = require('../helpers/testDb');

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Auth & RBAC Middleware', () => {
  test('authenticate returns 401 and logs ECS access_denied when header is missing', () => {
    const capture = createLogCapture();
    const authService = { verifyToken: jest.fn() };
    const authenticate = createAuthenticate({ authService, logger: capture.logger });

    const req = {
      method: 'GET',
      originalUrl: '/api/tickets',
      ip: '127.0.0.1',
      id: 'req-1',
      get: jest.fn().mockReturnValue(undefined),
    };
    const res = createMockRes();
    const next = jest.fn();

    authenticate(req, res, next);

    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
    expect(capture.entries[0].event.action).toBe('access_denied');
    expect(capture.entries[0].http.response.status_code).toBe(401);
  });

  test('authenticate populates req.user and calls next on valid token', () => {
    const capture = createLogCapture();
    const authService = {
      verifyToken: jest.fn().mockReturnValue({
        sub: '4',
        email: 'alice@kubesoc.local',
        name: 'Alice Martin',
        role: 'user',
      }),
    };
    const authenticate = createAuthenticate({ authService, logger: capture.logger });

    const req = {
      method: 'GET',
      originalUrl: '/api/tickets',
      ip: '127.0.0.1',
      id: 'req-2',
      get: jest.fn((header) =>
        header.toLowerCase() === 'authorization' ? 'Bearer valid.jwt.token' : ''
      ),
    };
    const res = createMockRes();
    const next = jest.fn();

    authenticate(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toEqual({
      id: 4,
      email: 'alice@kubesoc.local',
      fullName: 'Alice Martin',
      role: 'user',
    });
  });

  test('authorize returns 403 and logs ECS access_denied for unauthorized role', () => {
    const capture = createLogCapture();
    const authorize = createAuthorize(['admin'], capture.logger);

    const req = {
      method: 'PATCH',
      originalUrl: '/api/tickets/1',
      ip: '127.0.0.1',
      id: 'req-3',
      user: { id: 2, email: 'alice@kubesoc.local', role: 'user' },
      get: jest.fn().mockReturnValue('jest'),
    };
    const res = createMockRes();
    const next = jest.fn();

    authorize(req, res, next);

    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
    expect(capture.entries[0].event.action).toBe('access_denied');
    expect(capture.entries[0].event.category).toContain('iam');
  });
});
