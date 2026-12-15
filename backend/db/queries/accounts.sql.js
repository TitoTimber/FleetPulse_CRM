import { query } from '../../config/db.js';

export const listAccounts = async (ownerId, { search = '', limit = 25, offset = 0 }) => {
  const params = [ownerId];
  let whereSql = 'WHERE a.owner_id = $1';

  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    whereSql += ` AND (a.name ILIKE $${idx} OR COALESCE(a.domain, '') ILIKE $${idx} OR COALESCE(a.industry, '') ILIKE $${idx})`;
  }

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM accounts a ${whereSql}`,
    params
  );

  const dataParams = [...params, limit, offset];
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const { rows } = await query(
    `SELECT a.*,
            p.name AS parent_account_name,
            (
              SELECT COUNT(*)::int
              FROM contacts c
              WHERE c.account_id = a.id AND c.owner_id = $1
            ) AS contacts_count
     FROM accounts a
     LEFT JOIN accounts p
       ON p.id = a.parent_account_id AND p.owner_id = $1
     ${whereSql}
     ORDER BY a.name ASC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    dataParams
  );

  return { rows, total: countRes.rows[0]?.total || 0 };
};

export const listAccountOptions = async (ownerId) => {
  const { rows } = await query(
    `SELECT id, name
     FROM accounts
     WHERE owner_id = $1
     ORDER BY name ASC`,
    [ownerId]
  );
  return rows;
};

export const findAccountById = async (ownerId, id) => {
  // Scope every lookup by owner_id to prevent cross-tenant IDOR access.
  const { rows } = await query(
    `SELECT a.*, p.name AS parent_account_name
     FROM accounts a
     LEFT JOIN accounts p
       ON p.id = a.parent_account_id AND p.owner_id = $1
     WHERE a.id = $2 AND a.owner_id = $1`,
    [ownerId, id]
  );
  return rows[0] || null;
};

export const findChildAccounts = async (ownerId, parentId) => {
  const { rows } = await query(
    `SELECT id, name, domain, industry, employee_count
     FROM accounts
     WHERE owner_id = $1 AND parent_account_id = $2
     ORDER BY name ASC`,
    [ownerId, parentId]
  );
  return rows;
};

export const findAccountContacts = async (ownerId, accountId) => {
  const { rows } = await query(
    `SELECT id, name, email, phone, title, tags, favorite
     FROM contacts
     WHERE owner_id = $1 AND account_id = $2
     ORDER BY favorite DESC, name ASC`,
    [ownerId, accountId]
  );
  return rows;
};

export const findAccountDeals = async (ownerId, accountId) => {
  const { rows } = await query(
    `SELECT id, title, stage, priority, value_paise, expected_close_date, actual_close_date
     FROM deals
     WHERE owner_id = $1 AND account_id = $2
     ORDER BY updated_at DESC`,
    [ownerId, accountId]
  );
  return rows;
};

export const findAccountProjects = async (ownerId, accountId) => {
  const { rows } = await query(
    `SELECT id, name, status, budget_hours, start_date, target_end_date
     FROM projects
     WHERE owner_id = $1 AND account_id = $2
     ORDER BY start_date DESC`,
    [ownerId, accountId]
  );
  return rows;
};

export const createAccount = async (ownerId, data) => {
  const { rows } = await query(
    `INSERT INTO accounts (
      owner_id, parent_account_id, name, domain, industry, employee_count, website
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      ownerId,
      data.parent_account_id || null,
      data.name.trim(),
      data.domain ? data.domain.trim() : null,
      data.industry ? data.industry.trim() : null,
      data.employee_count ?? null,
      data.website ? data.website.trim() : null,
    ]
  );
  return rows[0];
};

export const updateAccount = async (ownerId, id, data) => {
  const { rows } = await query(
    `UPDATE accounts
     SET parent_account_id = $3,
         name = $4,
         domain = $5,
         industry = $6,
         employee_count = $7,
         website = $8,
         updated_at = NOW()
     WHERE id = $2 AND owner_id = $1
     RETURNING *`,
    [
      ownerId,
      id,
      data.parent_account_id || null,
      data.name.trim(),
      data.domain ? data.domain.trim() : null,
      data.industry ? data.industry.trim() : null,
      data.employee_count ?? null,
      data.website ? data.website.trim() : null,
    ]
  );
  return rows[0] || null;
};

export const deleteAccount = async (ownerId, id) => {
  const { rows } = await query(
    `DELETE FROM accounts
     WHERE id = $2 AND owner_id = $1
     RETURNING id`,
    [ownerId, id]
  );
  return rows[0] || null;
};
