'use strict';

const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { AppError } = require('../middleware/errorHandler');

function createAuthService({ userRepository, config }) {
  let dummyHashPromise = null;

  function getDummyHash() {
    if (!dummyHashPromise) {
      dummyHashPromise = bcrypt.hash(
        crypto.randomBytes(16).toString('hex'),
        Math.min(config.bcryptRounds, 10)
      );
    }
    return dummyHashPromise;
  }

  return {
    async hashPassword(plainPassword) {
      return bcrypt.hash(plainPassword, config.bcryptRounds);
    },

    async login({ email, password }) {
      const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const rawPassword = typeof password === 'string' ? password : '';

      if (!normalizedEmail || !rawPassword) {
        throw new AppError(400, 'Adresse e-mail et mot de passe requis.', 'VALIDATION_ERROR');
      }

      const user = await userRepository.findByEmail(normalizedEmail);
      if (!user) {
        const dummyHash = await getDummyHash();
        await bcrypt.compare(rawPassword, dummyHash);
        return { authenticated: false, email: normalizedEmail, reason: 'invalid_credentials' };
      }

      if (user.is_active === false) {
        return {
          authenticated: false,
          email: user.email,
          userId: user.id,
          role: user.role,
          reason: 'account_disabled',
        };
      }

      const passwordMatches = await bcrypt.compare(rawPassword, user.password_hash);
      if (!passwordMatches) {
        return {
          authenticated: false,
          email: user.email,
          userId: user.id,
          role: user.role,
          reason: 'invalid_credentials',
        };
      }

      const token = jwt.sign(
        {
          sub: String(user.id),
          email: user.email,
          name: user.full_name,
          role: user.role,
        },
        config.jwtSecret,
        {
          algorithm: 'HS256',
          expiresIn: config.jwtExpiresIn,
        }
      );

      return {
        authenticated: true,
        token,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          role: user.role,
        },
      };
    },

    verifyToken(token) {
      return jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    },
  };
}

module.exports = { createAuthService };
