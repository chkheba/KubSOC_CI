'use strict';

function mapTicketRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    createdBy: row.created_by,
    authorName: row.author_name,
    authorEmail: row.author_email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function createTicketRepository(pool) {
  const BASE_SELECT = `
    SELECT
      t.id,
      t.title,
      t.description,
      t.status,
      t.priority,
      t.created_by,
      u.full_name AS author_name,
      u.email AS author_email,
      t.created_at,
      t.updated_at
    FROM tickets t
    INNER JOIN users u ON u.id = t.created_by
  `;

  return {
    async findAll(filters = {}) {
      const conditions = [];
      const values = [];

      if (filters.createdBy !== undefined) {
        values.push(filters.createdBy);
        conditions.push(`t.created_by = $${values.length}`);
      }
      if (filters.status) {
        values.push(filters.status);
        conditions.push(`t.status = $${values.length}`);
      }
      if (filters.priority) {
        values.push(filters.priority);
        conditions.push(`t.priority = $${values.length}`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const query = `${BASE_SELECT} ${whereClause} ORDER BY t.created_at DESC, t.id DESC`;
      const result = await pool.query(query, values);
      return result.rows.map(mapTicketRow);
    },

    async findById(id) {
      const result = await pool.query(`${BASE_SELECT} WHERE t.id = $1`, [id]);
      return mapTicketRow(result.rows[0]);
    },

    async create({ title, description, createdBy }) {
      const insertResult = await pool.query(
        `INSERT INTO tickets (title, description, status, priority, created_by)
         VALUES ($1, $2, 'open', 'medium', $3)
         RETURNING id`,
        [title, description, createdBy]
      );
      return this.findById(insertResult.rows[0].id);
    },

    async update(id, { status, priority }) {
      const fields = [];
      const values = [];

      if (status !== undefined) {
        values.push(status);
        fields.push(`status = $${values.length}`);
      }
      if (priority !== undefined) {
        values.push(priority);
        fields.push(`priority = $${values.length}`);
      }

      if (fields.length === 0) {
        return this.findById(id);
      }

      fields.push('updated_at = NOW()');
      values.push(id);

      const updateResult = await pool.query(
        `UPDATE tickets SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING id`,
        values
      );

      if (updateResult.rows.length === 0) {
        return null;
      }

      return this.findById(updateResult.rows[0].id);
    },
  };
}

module.exports = { createTicketRepository, mapTicketRow };
