'use strict';

const { AppError } = require('../middleware/errorHandler');

function parsePositiveId(rawId) {
  const str = String(rawId || '').trim();
  if (!/^[1-9]\d*$/.test(str)) {
    throw new AppError(400, 'Identifiant de notification invalide.', 'INVALID_ID');
  }
  return Number(str);
}

function createNotificationService({ notificationRepository }) {
  return {
    async listForUser(user, { unreadOnly = false, limit = 30 } = {}) {
      let safeLimit = 30;
      if (limit !== undefined && limit !== '') {
        const parsed = Number(limit);
        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
          throw new AppError(400, 'Limite invalide (1 à 100).', 'INVALID_LIMIT');
        }
        safeLimit = parsed;
      }

      const [notifications, unreadCount] = await Promise.all([
        notificationRepository.findByUserId(user.id, {
          unreadOnly: Boolean(unreadOnly),
          limit: safeLimit,
        }),
        notificationRepository.countUnread(user.id),
      ]);

      return { notifications, unreadCount };
    },

    async markRead(user, rawId) {
      const id = parsePositiveId(rawId);
      const updated = await notificationRepository.markRead(id, user.id);
      if (!updated) {
        throw new AppError(404, 'Notification introuvable.', 'NOT_FOUND');
      }
      const unreadCount = await notificationRepository.countUnread(user.id);
      return { id, isRead: true, unreadCount };
    },

    async markAllRead(user) {
      const updatedCount = await notificationRepository.markAllRead(user.id);
      return { updatedCount, unreadCount: 0 };
    },

    async notify({ userId, type, title, message, ticketId = null }) {
      if (!notificationRepository || !userId) return null;
      return notificationRepository.create({ userId, type, title, message, ticketId });
    },

    async notifyMany(entries = []) {
      if (!notificationRepository || !entries.length) return [];
      const seen = new Set();
      const results = [];
      for (const entry of entries) {
        if (!entry || !entry.userId) continue;
        const key = `${entry.userId}:${entry.type}:${entry.ticketId || ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        results.push(await notificationRepository.create(entry));
      }
      return results;
    },
  };
}

module.exports = { createNotificationService };
