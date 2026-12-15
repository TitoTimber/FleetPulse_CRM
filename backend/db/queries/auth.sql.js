import { query } from '../../config/db.js';

export const findUserByEmail = async (email) => {
  const { rows } = await query(
    `SELECT id, name, email, password_hash, role, company, avatar, created_at, updated_at
     FROM users
     WHERE LOWER(email) = LOWER($1)`,
    [email.trim()]
  );
  return rows[0] || null;
};

export const findUserById = async (id) => {
  const { rows } = await query(
    `SELECT id, name, email, role, company, avatar, created_at, updated_at
     FROM users
     WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
};

export const findUserAuthById = async (id) => {
  const { rows } = await query(
    `SELECT id, password_hash
     FROM users
     WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
};

export const createUser = async ({ name, email, passwordHash, company = null }) => {
  // Normalize emails to lowercase on write to match the case-insensitive unique index.
  const normalizedEmail = email.trim().toLowerCase();
  const { rows } = await query(
    `INSERT INTO users (name, email, password_hash, role, company)
     VALUES ($1, $2, $3, 'owner', $4)
     RETURNING id, name, email, role, company, avatar, created_at, updated_at`,
    [name.trim(), normalizedEmail, passwordHash, company ? company.trim() : null]
  );
  return rows[0];
};

export const updateUserProfile = async (id, { name, company, avatar }) => {
  // Email and role are intentionally excluded so profile updates cannot alter identity or privilege.
  const { rows } = await query(
    `UPDATE users
     SET name = $2,
         company = $3,
         avatar = $4,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, name, email, role, company, avatar, created_at, updated_at`,
    [id, name.trim(), company ? company.trim() : null, avatar ? avatar.trim() : null]
  );
  return rows[0] || null;
};

export const updateUserPassword = async (id, passwordHash) => {
  const { rows } = await query(
    `UPDATE users
     SET password_hash = $2,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id`,
    [id, passwordHash]
  );
  return rows[0] || null;
};
