'use strict';

function parseDetails(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch (_err) {
    return {};
  }
}

function mapActivityRow(row) {
  return {
    id: row.id,
    actorId: row.actor_id,
    actorName: row.actor_name,
    actorEmail: row.actor_email,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    summary: row.summary,
    details: parseDetails(row.details),
    createdAt: row.created_at,
  };
}

function createActivityLogRepository(pool) {
  return {
    async create({ actorId, action, entityType = 'ticket', entityId = null, summary, details = {} }) {
      const result = await pool.query(
        `INSERT INTO activity_logs (actor_id, action, entity_type, entity_id, summary, details)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [actorId, action, entityType, entityId, summary, JSON.stringify(details)]
      );
      return result.rows[0].id;
    },

    async findAll({ action, limit = 50 } = {}) {
      const values = [];
      const conditions = [];

      if (action) {
        values.push(action);
        conditions.push(`a.action = $${values.length}`);
      }

      values.push(limit);
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const result = await pool.query(
        `SELECT
           a.id,
           a.actor_id,
           u.full_name AS actor_name,
           u.email AS actor_email,
           a.action,
           a.entity_type,
           a.entity_id,
           a.summary,
           a.details,
           a.created_at
         FROM activity_logs a
         INNER JOIN users u ON u.id = a.actor_id
         ${whereClause}
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT $${values.length}`,
        values
      );

      return result.rows.map(mapActivityRow);
    },
  };
}

module.exports = { createActivityLogRepository, mapActivityRow };
