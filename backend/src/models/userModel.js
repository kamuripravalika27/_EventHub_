const db = require('../config/db');

async function create({ name, email, passwordHash, role = 'user' }) {
  const normalizedEmail = email.trim().toLowerCase();
  const { rows } = await db.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at`,
    [name.trim(), normalizedEmail, passwordHash, role]
  );
  return rows[0];
}

async function findByEmail(email) {
  const normalizedEmail = email.trim().toLowerCase();
  const { rows } = await db.query(
    `SELECT id, name, email, password_hash, role, created_at
     FROM users
     WHERE email = $1`,
    [normalizedEmail]
  );
  return rows[0] || null;
}

async function findById(id) {
  const { rows } = await db.query(
    `SELECT id, name, email, role, created_at
     FROM users
     WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
}

module.exports = {
  create,
  findByEmail,
  findById,
};
