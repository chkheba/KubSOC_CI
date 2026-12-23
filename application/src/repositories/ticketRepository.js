'use strict';

function mapTicketRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    category: row.category || 'other',
    location: row.location || null,
    equipment: row.equipment || null,
    createdBy: row.created_by,
    authorName: row.author_name,
    authorEmail: row.author_email,
    assignedTo: row.assigned_to ?? null,
    assigneeName: row.assignee_name || null,
    assigneeEmail: row.assignee_email || null,
    assigneeRole: row.assignee_role || null,
    resolutionStatus: row.resolution_status || 'none',
    resolutionNote: row.resolution_note || null,
    resolutionSubmittedBy: row.resolution_submitted_by ?? null,
    resolutionSubmittedByName: row.resolution_submitted_by_name || null,
    resolutionSubmittedAt: row.resolution_submitted_at || null,
    resolutionReviewedBy: row.resolution_reviewed_by ?? null,
    resolutionReviewedByName: row.resolution_reviewed_by_name || null,
    resolutionReviewedAt: row.resolution_reviewed_at || null,
    resolutionReviewNote: row.resolution_review_note || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCommentRow(row) {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    authorId: row.author_id,
    authorName: row.author_name,
    authorEmail: row.author_email,
    authorRole: row.author_role,
    body: row.body,
    createdAt: row.created_at,
  };
}

function mapHistoryRow(row) {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    actorId: row.actor_id,
    actorName: row.actor_name,
    actorEmail: row.actor_email,
    actorRole: row.actor_role,
    action: row.action,
    fieldName: row.field_name,
    oldValue: row.old_value,
    newValue: row.new_value,
    createdAt: row.created_at,
  };
}

const SORT_EXPRESSIONS = Object.freeze({
  created_at: 't.created_at',
  updated_at: 't.updated_at',
  id: 't.id',
  status:
    "CASE t.status WHEN 'open' THEN 1 WHEN 'assigned' THEN 2 WHEN 'in_progress' THEN 3 WHEN 'pending' THEN 4 WHEN 'resolved' THEN 5 ELSE 6 END",
  priority:
    "CASE t.priority WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END",
});

function createTicketRepository(pool) {
  const BASE_SELECT = `
    SELECT
      t.id,
      t.title,
      t.description,
      t.status,
      t.priority,
      t.category,
      t.location,
      t.equipment,
      t.created_by,
      u.full_name AS author_name,
      u.email AS author_email,
      t.assigned_to,
      a.full_name AS assignee_name,
      a.email AS assignee_email,
      a.role AS assignee_role,
      t.resolution_status,
      t.resolution_note,
      t.resolution_submitted_by,
      rs.full_name AS resolution_submitted_by_name,
      t.resolution_submitted_at,
      t.resolution_reviewed_by,
      rr.full_name AS resolution_reviewed_by_name,
      t.resolution_reviewed_at,
      t.resolution_review_note,
      t.created_at,
      t.updated_at
    FROM tickets t
    INNER JOIN users u ON u.id = t.created_by
    LEFT JOIN users a ON a.id = t.assigned_to
    LEFT JOIN users rs ON rs.id = t.resolution_submitted_by
    LEFT JOIN users rr ON rr.id = t.resolution_reviewed_by
  `;

  return {
    async findAll(filters = {}) {
      const conditions = [];
      const values = [];

      if (filters.createdBy !== undefined) {
        values.push(filters.createdBy);
        conditions.push(`t.created_by = $${values.length}`);
      }
      if (filters.mineUserId !== undefined) {
        values.push(filters.mineUserId);
        conditions.push(`(t.created_by = $${values.length} OR t.assigned_to = $${values.length})`);
      }
      if (filters.status) {
        values.push(filters.status);
        conditions.push(`t.status = $${values.length}`);
      }
      if (filters.priority) {
        values.push(filters.priority);
        conditions.push(`t.priority = $${values.length}`);
      }
      if (filters.category) {
        values.push(filters.category);
        conditions.push(`t.category = $${values.length}`);
      }
      if (filters.resolutionStatus) {
        values.push(filters.resolutionStatus);
        conditions.push(`t.resolution_status = $${values.length}`);
      }
      if (filters.assignedTo === 'unassigned') {
        conditions.push('t.assigned_to IS NULL');
      } else if (filters.assignedTo !== undefined) {
        values.push(filters.assignedTo);
        conditions.push(`t.assigned_to = $${values.length}`);
      }
      if (filters.search) {
        const trimmed = filters.search.trim();
        const pattern = `%${trimmed.toLowerCase()}%`;
        values.push(pattern);
        const likeIndex = values.length;
        const idMatch = trimmed.replace(/^#/, '');
        const textClause = `LOWER(t.title) LIKE $${likeIndex} OR LOWER(t.description) LIKE $${likeIndex} OR LOWER(COALESCE(t.location, '')) LIKE $${likeIndex} OR LOWER(COALESCE(t.equipment, '')) LIKE $${likeIndex}`;
        if (/^[1-9]\d*$/.test(idMatch)) {
          values.push(Number(idMatch));
          const idIndex = values.length;
          conditions.push(`(${textClause} OR t.id = $${idIndex})`);
        } else {
          conditions.push(`(${textClause})`);
        }
      }

      const sortExpr = SORT_EXPRESSIONS[filters.sortBy] || SORT_EXPRESSIONS.created_at;
      const sortDir = filters.sortDir === 'asc' ? 'ASC' : 'DESC';
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const limitClause = filters.limit ? `LIMIT ${Number(filters.limit)}` : '';
      const query = `${BASE_SELECT} ${whereClause} ORDER BY ${sortExpr} ${sortDir}, t.id DESC ${limitClause}`;
      const result = await pool.query(query, values);
      return result.rows.map(mapTicketRow);
    },

    async findById(id) {
      const result = await pool.query(`${BASE_SELECT} WHERE t.id = $1`, [id]);
      return mapTicketRow(result.rows[0]);
    },

    async create({
      title,
      description,
      category = 'other',
      location = null,
      equipment = null,
      createdBy,
    }) {
      const insertResult = await pool.query(
        `INSERT INTO tickets (title, description, status, priority, category, location, equipment, created_by)
         VALUES ($1, $2, 'open', 'medium', $3, $4, $5, $6)
         RETURNING id`,
        [title, description, category, location, equipment, createdBy]
      );
      return this.findById(insertResult.rows[0].id);
    },

    async update(id, fields = {}) {
      const updates = [];
      const values = [];

      const columnMap = [
        ['title', 'title'],
        ['description', 'description'],
        ['status', 'status'],
        ['priority', 'priority'],
        ['category', 'category'],
        ['assignedTo', 'assigned_to'],
        ['location', 'location'],
        ['equipment', 'equipment'],
        ['resolutionNote', 'resolution_note'],
        ['resolutionStatus', 'resolution_status'],
        ['resolutionSubmittedBy', 'resolution_submitted_by'],
        ['resolutionSubmittedAt', 'resolution_submitted_at'],
        ['resolutionReviewedBy', 'resolution_reviewed_by'],
        ['resolutionReviewedAt', 'resolution_reviewed_at'],
        ['resolutionReviewNote', 'resolution_review_note'],
      ];

      for (const [prop, col] of columnMap) {
        if (fields[prop] !== undefined) {
          values.push(fields[prop]);
          updates.push(`${col} = $${values.length}`);
        }
      }

      if (updates.length === 0) {
        return this.findById(id);
      }

      updates.push('updated_at = NOW()');
      values.push(id);

      const updateResult = await pool.query(
        `UPDATE tickets SET ${updates.join(', ')} WHERE id = $${values.length} RETURNING id`,
        values
      );

      if (updateResult.rows.length === 0) {
        return null;
      }

      return this.findById(updateResult.rows[0].id);
    },

    async deleteById(id) {
      const result = await pool.query('DELETE FROM tickets WHERE id = $1 RETURNING id', [id]);
      return result.rows.length > 0;
    },

    async findCommentsByTicketId(ticketId) {
      const result = await pool.query(
        `SELECT
           c.id,
           c.ticket_id,
           c.author_id,
           u.full_name AS author_name,
           u.email AS author_email,
           u.role AS author_role,
           c.body,
           c.created_at
         FROM ticket_comments c
         INNER JOIN users u ON u.id = c.author_id
         WHERE c.ticket_id = $1
         ORDER BY c.created_at ASC, c.id ASC`,
        [ticketId]
      );
      return result.rows.map(mapCommentRow);
    },

    async addComment({ ticketId, authorId, body }) {
      const insertResult = await pool.query(
        `INSERT INTO ticket_comments (ticket_id, author_id, body)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [ticketId, authorId, body]
      );

      await pool.query('UPDATE tickets SET updated_at = NOW() WHERE id = $1', [ticketId]);

      const result = await pool.query(
        `SELECT
           c.id,
           c.ticket_id,
           c.author_id,
           u.full_name AS author_name,
           u.email AS author_email,
           u.role AS author_role,
           c.body,
           c.created_at
         FROM ticket_comments c
         INNER JOIN users u ON u.id = c.author_id
         WHERE c.id = $1`,
        [insertResult.rows[0].id]
      );
      return mapCommentRow(result.rows[0]);
    },

    async findHistoryByTicketId(ticketId) {
      const result = await pool.query(
        `SELECT
           h.id,
           h.ticket_id,
           h.actor_id,
           u.full_name AS actor_name,
           u.email AS actor_email,
           u.role AS actor_role,
           h.action,
           h.field_name,
           h.old_value,
           h.new_value,
           h.created_at
         FROM ticket_history h
         INNER JOIN users u ON u.id = h.actor_id
         WHERE h.ticket_id = $1
         ORDER BY h.created_at DESC, h.id DESC`,
        [ticketId]
      );
      return result.rows.map(mapHistoryRow);
    },

    async addHistory({ ticketId, actorId, action, fieldName = null, oldValue = null, newValue = null }) {
      await pool.query(
        `INSERT INTO ticket_history (ticket_id, actor_id, action, field_name, old_value, new_value)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [ticketId, actorId, action, fieldName, oldValue, newValue]
      );
    },

    async getDashboardStats({ createdBy, mineUserId, userId } = {}) {
      const filter = {};
      if (createdBy !== undefined) filter.createdBy = createdBy;
      if (mineUserId !== undefined) filter.mineUserId = mineUserId;

      const scopedTickets = await this.findAll(filter);

      const byStatus = {
        open: 0,
        assigned: 0,
        in_progress: 0,
        pending: 0,
        resolved: 0,
        closed: 0,
      };
      const byPriority = { low: 0, medium: 0, high: 0, critical: 0 };
      const byCategory = { network: 0, software: 0, hardware: 0, access: 0, other: 0 };

      let unassigned = 0;
      let assignedToMe = 0;
      let pendingValidation = 0;
      const pendingResolutions = [];

      for (const ticket of scopedTickets) {
        if (Object.prototype.hasOwnProperty.call(byStatus, ticket.status)) {
          byStatus[ticket.status] += 1;
        }
        if (Object.prototype.hasOwnProperty.call(byPriority, ticket.priority)) {
          byPriority[ticket.priority] += 1;
        }
        const cat = ticket.category || 'other';
        if (Object.prototype.hasOwnProperty.call(byCategory, cat)) {
          byCategory[cat] += 1;
        }
        if (!ticket.assignedTo) {
          unassigned += 1;
        }
        if (userId && ticket.assignedTo === userId) {
          assignedToMe += 1;
        }
        if (ticket.resolutionStatus === 'pending_validation') {
          pendingValidation += 1;
          pendingResolutions.push(ticket);
        }
      }

      return {
        summary: {
          total: scopedTickets.length,
          open: byStatus.open,
          assigned: byStatus.assigned,
          inProgress: byStatus.in_progress,
          pending: byStatus.pending,
          resolved: byStatus.resolved,
          closed: byStatus.closed,
          critical: byPriority.critical,
          unassigned,
          assignedToMe,
          pendingValidation,
        },
        byStatus,
        byPriority,
        byCategory,
        recentTickets: scopedTickets.slice(0, 5),
        pendingResolutions: pendingResolutions.slice(0, 5),
      };
    },
  };
}

module.exports = {
  createTicketRepository,
  mapTicketRow,
  mapCommentRow,
  mapHistoryRow,
  SORT_EXPRESSIONS,
};
