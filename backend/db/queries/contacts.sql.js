import { query } from '../../config/db.js';

export const listContacts = async (
  ownerId,
  { search = '', tag = '', favoriteOnly = false, accountId = '', limit = 25, offset = 0 }
) => {
  const params = [ownerId];
  let whereSql = 'WHERE c.owner_id = $1';

  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    whereSql += ` AND (c.name || ' ' || c.email || ' ' || COALESCE(c.company, '')) ILIKE $${idx}`;
  }

  if (tag.trim()) {
    params.push(tag.trim());
    whereSql += ` AND $${params.length} = ANY(c.tags)`;
  }

  if (favoriteOnly) {
    whereSql += ' AND c.favorite = TRUE';
  }

  if (accountId) {
    params.push(accountId);
    whereSql += ` AND c.account_id = $${params.length}`;
  }

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM contacts c ${whereSql}`,
    params
  );

  const dataParams = [...params, limit, offset];
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const { rows } = await query(
    `SELECT c.*, a.name AS account_name
     FROM contacts c
     LEFT JOIN accounts a
       ON a.id = c.account_id AND a.owner_id = $1
     ${whereSql}
     ORDER BY c.favorite DESC, c.name ASC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    dataParams
  );

  const summaryRes = await query(
    `SELECT COUNT(*)::int AS total_contacts,
            COUNT(*) FILTER (WHERE favorite = TRUE)::int AS favorite_contacts,
            COUNT(DISTINCT account_id)::int AS accounts_covered,
            COUNT(*) FILTER (WHERE COALESCE(array_length(tags, 1), 0) > 0)::int AS tagged_contacts
     FROM contacts
     WHERE owner_id = $1`,
    [ownerId]
  );

  const tagsRes = await query(
    `SELECT DISTINCT UNNEST(tags) AS tag
     FROM contacts
     WHERE owner_id = $1
     ORDER BY tag ASC`,
    [ownerId]
  );

  return {
    rows,
    total: countRes.rows[0]?.total || 0,
    summary: summaryRes.rows[0],
    availableTags: tagsRes.rows.map((r) => r.tag),
  };
};

export const findContactById = async (ownerId, id) => {
  const { rows } = await query(
    `SELECT c.*, a.name AS account_name
     FROM contacts c
     LEFT JOIN accounts a
       ON a.id = c.account_id AND a.owner_id = $1
     WHERE c.id = $2 AND c.owner_id = $1`,
    [ownerId, id]
  );
  return rows[0] || null;
};

export const createContact = async (ownerId, data) => {
  const normalizedEmail = data.email.trim().toLowerCase();
  const { rows } = await query(
    `INSERT INTO contacts (
      owner_id, account_id, name, email, phone, company, title, tags, notes, favorite
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      ownerId,
      data.account_id || null,
      data.name.trim(),
      normalizedEmail,
      data.phone ? data.phone.trim() : null,
      data.company ? data.company.trim() : null,
      data.title ? data.title.trim() : null,
      data.tags || [],
      data.notes ? data.notes.trim() : null,
      Boolean(data.favorite),
    ]
  );
  return rows[0];
};

export const updateContact = async (ownerId, id, data) => {
  const normalizedEmail = data.email.trim().toLowerCase();
  const { rows } = await query(
    `UPDATE contacts
     SET account_id = $3,
         name = $4,
         email = $5,
         phone = $6,
         company = $7,
         title = $8,
         tags = $9,
         notes = $10,
         favorite = $11,
         updated_at = NOW()
     WHERE id = $2 AND owner_id = $1
     RETURNING *`,
    [
      ownerId,
      id,
      data.account_id || null,
      data.name.trim(),
      normalizedEmail,
      data.phone ? data.phone.trim() : null,
      data.company ? data.company.trim() : null,
      data.title ? data.title.trim() : null,
      data.tags || [],
      data.notes ? data.notes.trim() : null,
      Boolean(data.favorite),
    ]
  );
  return rows[0] || null;
};

export const toggleContactFavorite = async (ownerId, id) => {
  const { rows } = await query(
    `UPDATE contacts
     SET favorite = NOT favorite,
         updated_at = NOW()
     WHERE id = $2 AND owner_id = $1
     RETURNING *`,
    [ownerId, id]
  );
  return rows[0] || null;
};

export const deleteContact = async (ownerId, id) => {
  const { rows } = await query(
    `DELETE FROM contacts
     WHERE id = $2 AND owner_id = $1
     RETURNING id`,
    [ownerId, id]
  );
  return rows[0] || null;
};
