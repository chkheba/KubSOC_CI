'use strict';

function mapUserRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    isActive: row.is_active !== false,
    department: row.department || null,
    phone: row.phone || null,
    location: row.location || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
  };
}

function createUserRepository(pool) {
  const SAFE_COLUMNS = `
    id, email, full_name, role, is_active, department, phone, location, created_at, updated_at
  `;

  return {
    async findByEmail(email) {
      const result = await pool.query(
        `SELECT id, email, full_name, password_hash, role, is_active, department, phone, location, created_at, updated_at
         FROM users
         WHERE LOWER(email) = LOWER($1)`,
        [email]
      );
      return result.rows[0] || null;
    },

    async findById(id) {
      const result = await pool.query(
        `SELECT ${SAFE_COLUMNS}
         FROM users
         WHERE id = $1`,
        [id]
      );
      const row = result.rows[0];
      if (!row) return null;
      return {
        ...mapUserRow(row),
        full_name: row.full_name,
      };
    },

    async findByIdWithHash(id) {
      const result = await pool.query(
        `SELECT id, email, full_name, password_hash, role, is_active, department, phone, location, created_at, updated_at
         FROM users
         WHERE id = $1`,
        [id]
      );
      return result.rows[0] || null;
    },

    async findAll({ role, search, activeOnly } = {}) {
      const conditions = [];
      const values = [];

      if (role) {
        values.push(role);
        conditions.push(`role = $${values.length}`);
      }
      if (activeOnly) {
        conditions.push('is_active = TRUE');
      }
      if (search) {
        values.push(`%${search.trim().toLowerCase()}%`);
        conditions.push(
          `(LOWER(full_name) LIKE $${values.length} OR LOWER(email) LIKE $${values.length} OR LOWER(COALESCE(department, '')) LIKE $${values.length})`
        );
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const result = await pool.query(
        `SELECT ${SAFE_COLUMNS}
         FROM users
         ${whereClause}
         ORDER BY id ASC`,
        values
      );
      return result.rows.map(mapUserRow);
    },

    async findAdmins() {
      const result = await pool.query(
        `SELECT ${SAFE_COLUMNS}
         FROM users
         WHERE role = 'admin' AND is_active = TRUE
         ORDER BY full_name ASC, id ASC`
      );
      return result.rows.map(mapUserRow);
    },

    async findTechnicians() {
      const result = await pool.query(
        `SELECT ${SAFE_COLUMNS}
         FROM users
         WHERE role = 'technician' AND is_active = TRUE
         ORDER BY full_name ASC, id ASC`
      );
      return result.rows.map(mapUserRow);
    },

    async findAssignees() {
      const result = await pool.query(
        `SELECT ${SAFE_COLUMNS}
         FROM users
         WHERE role IN ('technician', 'admin') AND is_active = TRUE
         ORDER BY CASE role WHEN 'technician' THEN 1 ELSE 2 END, full_name ASC, id ASC`
      );
      return result.rows.map(mapUserRow);
    },

    async create({
      email,
      fullName,
      passwordHash,
      role,
      department = null,
      phone = null,
      location = null,
    }) {
      const result = await pool.query(
        `INSERT INTO users (email, full_name, password_hash, role, department, phone, location)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING ${SAFE_COLUMNS}`,
        [email, fullName, passwordHash, role, department, phone, location]
      );
      return mapUserRow(result.rows[0]);
    },

    async update(id, fields = {}) {
      const updates = [];
      const values = [];

      if (fields.fullName !== undefined) {
        values.push(fields.fullName);
        updates.push(`full_name = $${values.length}`);
      }
      if (fields.role !== undefined) {
        values.push(fields.role);
        updates.push(`role = $${values.length}`);
      }
      if (fields.isActive !== undefined) {
        values.push(Boolean(fields.isActive));
        updates.push(`is_active = $${values.length}`);
      }
      if (fields.department !== undefined) {
        values.push(fields.department);
        updates.push(`department = $${values.length}`);
      }
      if (fields.phone !== undefined) {
        values.push(fields.phone);
        updates.push(`phone = $${values.length}`);
      }
      if (fields.location !== undefined) {
        values.push(fields.location);
        updates.push(`location = $${values.length}`);
      }
      if (fields.passwordHash !== undefined) {
        values.push(fields.passwordHash);
        updates.push(`password_hash = $${values.length}`);
      }

      if (updates.length === 0) {
        return this.findById(id);
      }

      updates.push('updated_at = NOW()');
      values.push(id);

      const result = await pool.query(
        `UPDATE users
         SET ${updates.join(', ')}
         WHERE id = $${values.length}
         RETURNING ${SAFE_COLUMNS}`,
        values
      );

      return mapUserRow(result.rows[0]);
    },
  };
}

module.exports = { createUserRepository, mapUserRow };
