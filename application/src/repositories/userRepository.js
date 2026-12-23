'use strict';

function createUserRepository(pool) {
  return {
    async findByEmail(email) {
      const result = await pool.query(
        `SELECT id, email, full_name, password_hash, role, created_at
         FROM users
         WHERE LOWER(email) = LOWER($1)`,
        [email]
      );
      return result.rows[0] || null;
    },

    async findById(id) {
      const result = await pool.query(
        `SELECT id, email, full_name, role, created_at
         FROM users
         WHERE id = $1`,
        [id]
      );
      return result.rows[0] || null;
    },
  };
}

module.exports = { createUserRepository };
