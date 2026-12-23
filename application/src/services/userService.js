'use strict';

const bcrypt = require('bcrypt');
const { AppError } = require('../middleware/errorHandler');

const VALID_ROLES = Object.freeze(['user', 'technician', 'admin']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parsePositiveId(rawId) {
  const str = String(rawId || '').trim();
  if (!/^[1-9]\d*$/.test(str)) {
    throw new AppError(400, 'Identifiant utilisateur invalide.', 'INVALID_ID');
  }
  return Number(str);
}

function cleanOptionalString(value, maxLen, fieldLabel) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw new AppError(400, `Champ ${fieldLabel} invalide.`, 'VALIDATION_ERROR');
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    throw new AppError(
      400,
      `${fieldLabel} ne peut pas dépasser ${maxLen} caractères.`,
      'VALIDATION_ERROR'
    );
  }
  return trimmed || null;
}

function createUserService({ userRepository, activityLogRepository = null, config }) {
  async function recordActivity(entry) {
    if (activityLogRepository && typeof activityLogRepository.create === 'function') {
      await activityLogRepository.create(entry);
    }
  }

  return {
    async listUsers(actor, filters = {}) {
      if (actor.role !== 'admin') {
        throw new AppError(403, 'Accès refusé : droits administrateur requis.', 'FORBIDDEN');
      }

      const query = {};
      if (filters.role) {
        if (!VALID_ROLES.includes(filters.role)) {
          throw new AppError(400, 'Filtre de rôle invalide.', 'INVALID_ROLE');
        }
        query.role = filters.role;
      }
      if (filters.search && typeof filters.search === 'string' && filters.search.trim()) {
        query.search = filters.search.trim().slice(0, 100);
      }

      return userRepository.findAll(query);
    },

    async createUser(actor, payload = {}) {
      if (actor.role !== 'admin') {
        throw new AppError(403, 'Accès refusé : droits administrateur requis.', 'FORBIDDEN');
      }

      const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
      const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : '';
      const password = typeof payload.password === 'string' ? payload.password : '';
      const role = payload.role || 'user';

      if (!EMAIL_REGEX.test(email) || email.length > 255) {
        throw new AppError(400, 'Adresse e-mail invalide.', 'INVALID_EMAIL');
      }
      if (fullName.length < 2 || fullName.length > 150) {
        throw new AppError(
          400,
          'Le nom complet doit contenir entre 2 et 150 caractères.',
          'INVALID_NAME'
        );
      }
      if (password.length < 8 || password.length > 128) {
        throw new AppError(
          400,
          'Le mot de passe doit contenir au moins 8 caractères.',
          'INVALID_PASSWORD'
        );
      }
      if (!VALID_ROLES.includes(role)) {
        throw new AppError(
          400,
          `Rôle invalide. Valeurs autorisées : ${VALID_ROLES.join(', ')}.`,
          'INVALID_ROLE'
        );
      }

      const existing = await userRepository.findByEmail(email);
      if (existing) {
        throw new AppError(409, 'Un compte existe déjà avec cette adresse e-mail.', 'EMAIL_EXISTS');
      }

      const department = cleanOptionalString(payload.department, 100, 'Département');
      const phone = cleanOptionalString(payload.phone, 40, 'Téléphone');
      const location = cleanOptionalString(payload.location, 120, 'Localisation');
      const passwordHash = await bcrypt.hash(password, config.bcryptRounds);

      const created = await userRepository.create({
        email,
        fullName,
        passwordHash,
        role,
        department: department ?? null,
        phone: phone ?? null,
        location: location ?? null,
      });

      await recordActivity({
        actorId: actor.id,
        action: 'user_created',
        entityType: 'user',
        entityId: created.id,
        summary: `Compte créé : ${created.fullName} (${created.email}) — rôle ${created.role}`,
        details: { role: created.role },
      });

      return created;
    },

    async updateUser(actor, rawId, payload = {}) {
      if (actor.role !== 'admin') {
        throw new AppError(403, 'Accès refusé : droits administrateur requis.', 'FORBIDDEN');
      }

      const targetId = parsePositiveId(rawId);
      const existing = await userRepository.findById(targetId);
      if (!existing) {
        throw new AppError(404, 'Utilisateur introuvable.', 'NOT_FOUND');
      }

      const updates = {};
      const auditChanges = {};

      if (payload.fullName !== undefined) {
        const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : '';
        if (fullName.length < 2 || fullName.length > 150) {
          throw new AppError(
            400,
            'Le nom complet doit contenir entre 2 et 150 caractères.',
            'INVALID_NAME'
          );
        }
        updates.fullName = fullName;
        auditChanges.fullName = fullName;
      }

      if (payload.role !== undefined) {
        if (!VALID_ROLES.includes(payload.role)) {
          throw new AppError(
            400,
            `Rôle invalide. Valeurs autorisées : ${VALID_ROLES.join(', ')}.`,
            'INVALID_ROLE'
          );
        }
        if (targetId === actor.id && payload.role !== 'admin') {
          throw new AppError(
            400,
            'Vous ne pouvez pas retirer vos propres droits administrateur.',
            'SELF_DEMOTION_FORBIDDEN'
          );
        }
        updates.role = payload.role;
        auditChanges.role = payload.role;
      }

      if (payload.isActive !== undefined) {
        if (typeof payload.isActive !== 'boolean') {
          throw new AppError(400, 'Le champ isActive doit être un booléen.', 'INVALID_STATUS');
        }
        if (targetId === actor.id && payload.isActive === false) {
          throw new AppError(
            400,
            'Vous ne pouvez pas désactiver votre propre compte.',
            'SELF_DISABLE_FORBIDDEN'
          );
        }
        updates.isActive = payload.isActive;
        auditChanges.isActive = payload.isActive;
      }

      if (payload.department !== undefined) {
        updates.department = cleanOptionalString(payload.department, 100, 'Département');
      }
      if (payload.phone !== undefined) {
        updates.phone = cleanOptionalString(payload.phone, 40, 'Téléphone');
      }
      if (payload.location !== undefined) {
        updates.location = cleanOptionalString(payload.location, 120, 'Localisation');
      }

      if (payload.password !== undefined && payload.password !== '') {
        if (typeof payload.password !== 'string' || payload.password.length < 8) {
          throw new AppError(
            400,
            'Le nouveau mot de passe doit contenir au moins 8 caractères.',
            'INVALID_PASSWORD'
          );
        }
        updates.passwordHash = await bcrypt.hash(payload.password, config.bcryptRounds);
        auditChanges.passwordReset = true;
      }

      if (Object.keys(updates).length === 0) {
        throw new AppError(400, 'Aucune modification fournie.', 'EMPTY_UPDATE');
      }

      const updated = await userRepository.update(targetId, updates);

      await recordActivity({
        actorId: actor.id,
        action: 'user_updated',
        entityType: 'user',
        entityId: targetId,
        summary: `Compte ${updated.email} mis à jour (rôle: ${updated.role}, actif: ${
          updated.isActive ? 'oui' : 'non'
        })`,
        details: auditChanges,
      });

      return { user: updated, changes: auditChanges };
    },

    async getProfile(user) {
      const profile = await userRepository.findById(user.id);
      if (!profile) {
        throw new AppError(404, 'Profil introuvable.', 'NOT_FOUND');
      }
      const { full_name: _ignored, ...safeProfile } = profile;
      return safeProfile;
    },

    async updateProfile(user, payload = {}) {
      const updates = {};
      let passwordChanged = false;

      if (payload.fullName !== undefined) {
        const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : '';
        if (fullName.length < 2 || fullName.length > 150) {
          throw new AppError(
            400,
            'Le nom complet doit contenir entre 2 et 150 caractères.',
            'INVALID_NAME'
          );
        }
        updates.fullName = fullName;
      }

      if (payload.department !== undefined) {
        updates.department = cleanOptionalString(payload.department, 100, 'Département');
      }
      if (payload.phone !== undefined) {
        updates.phone = cleanOptionalString(payload.phone, 40, 'Téléphone');
      }
      if (payload.location !== undefined) {
        updates.location = cleanOptionalString(payload.location, 120, 'Localisation');
      }

      if (payload.newPassword !== undefined && payload.newPassword !== '') {
        const currentPassword =
          typeof payload.currentPassword === 'string' ? payload.currentPassword : '';
        const newPassword = typeof payload.newPassword === 'string' ? payload.newPassword : '';

        if (!currentPassword) {
          throw new AppError(
            400,
            'Le mot de passe actuel est requis pour définir un nouveau mot de passe.',
            'CURRENT_PASSWORD_REQUIRED'
          );
        }
        if (newPassword.length < 8 || newPassword.length > 128) {
          throw new AppError(
            400,
            'Le nouveau mot de passe doit contenir au moins 8 caractères.',
            'INVALID_PASSWORD'
          );
        }

        const withHash = await userRepository.findByIdWithHash(user.id);
        if (!withHash) {
          throw new AppError(404, 'Utilisateur introuvable.', 'NOT_FOUND');
        }

        const matches = await bcrypt.compare(currentPassword, withHash.password_hash);
        if (!matches) {
          throw new AppError(400, 'Mot de passe actuel incorrect.', 'INVALID_CURRENT_PASSWORD');
        }

        updates.passwordHash = await bcrypt.hash(newPassword, config.bcryptRounds);
        passwordChanged = true;
      }

      if (Object.keys(updates).length === 0) {
        throw new AppError(400, 'Aucune modification à enregistrer.', 'EMPTY_UPDATE');
      }

      const updated = await userRepository.update(user.id, updates);
      return { profile: updated, passwordChanged };
    },
  };
}

module.exports = { createUserService, VALID_ROLES };
