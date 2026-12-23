'use strict';

function mapNotificationRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    title: row.title,
    message: row.message,
    ticketId: row.ticket_id ?? null,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

function createNotificationRepository(pool) {
  return {
    async create({ userId, type, title, message, ticketId = null }) {
      const result = await pool.query(
        `INSERT INTO notifications (user_id, type, title, message, ticket_id)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, user_id, type, title, message, ticket_id, is_read, created_at`,
        [userId, type, title, message, ticketId]
      );
      return mapNotificationRow(result.rows[0]);
    },

    async findByUserId(userId, { unreadOnly = false, limit = 30 } = {}) {
      const conditions = ['user_id = $1'];
      const values = [userId];

      if (unreadOnly) {
        conditions.push('is_read = FALSE');
      }

      values.push(limit);
      const result = await pool.query(
        `SELECT id, user_id, type, title, message, ticket_id, is_read, created_at
         FROM notifications
         WHERE ${conditions.join(' AND ')}
         ORDER BY created_at DESC, id DESC
         LIMIT $${values.length}`,
        values
      );

      return result.rows.map(mapNotificationRow);
    },

    async countUnread(userId) {
      const result = await pool.query(
        `SELECT COUNT(*)::int AS count
         FROM notifications
         WHERE user_id = $1 AND is_read = FALSE`,
        [userId]
      );
      return result.rows[0] ? result.rows[0].count : 0;
    },

    async markRead(id, userId) {
      const result = await pool.query(
        `UPDATE notifications
         SET is_read = TRUE
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [id, userId]
      );
      return result.rows.length > 0;
    },

    async markAllRead(userId) {
      const result = await pool.query(
        `UPDATE notifications
         SET is_read = TRUE
         WHERE user_id = $1 AND is_read = FALSE
         RETURNING id`,
        [userId]
      );
      return result.rows.length;
    },
  };
}

module.exports = { createNotificationRepository, mapNotificationRow };
