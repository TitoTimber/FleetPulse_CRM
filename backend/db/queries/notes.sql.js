import { query } from '../../config/db.js';
import { ApiError } from '../../utils/apiError.js';

const SORT_COLUMNS = Object.assign(Object.create(null), {
  pinned: 'n.pinned',
  created_at: 'n.created_at',
  updated_at: 'n.updated_at',
});

const resolveNoteSort = (sortBy, sortDir) => {
  const safeCol = Object.hasOwn(SORT_COLUMNS, sortBy) ? SORT_COLUMNS[sortBy] : null;
  const safeDir = String(sortDir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  if (!safeCol) {
    return 'n.pinned DESC, n.created_at DESC';
  }
  return `${safeCol} ${safeDir}, n.created_at DESC`;
};

/**
 * Verifies every linked lead, contact, or deal belongs to ownerId before writing.
 * Returns 404 (never 403) on cross-tenant IDs to prevent IDOR enumeration.
 */
export const verifyNoteLinks = async (ownerId, { lead_id, contact_id, deal_id }) => {
  const checks = [];
  if (lead_id) {
    checks.push(
      query('SELECT id FROM leads WHERE id = $1 AND owner_id = $2', [lead_id, ownerId]).then(
        (r) => {
          if (r.rows.length === 0) throw new ApiError(404, 'Linked lead not found.');
        }
      )
    );
  }
  if (contact_id) {
    checks.push(
      query('SELECT id FROM contacts WHERE id = $1 AND owner_id = $2', [contact_id, ownerId]).then(
        (r) => {
          if (r.rows.length === 0) throw new ApiError(404, 'Linked contact not found.');
        }
      )
    );
  }
  if (deal_id) {
    checks.push(
      query('SELECT id FROM deals WHERE id = $1 AND owner_id = $2', [deal_id, ownerId]).then(
        (r) => {
          if (r.rows.length === 0) throw new ApiError(404, 'Linked deal not found.');
        }
      )
    );
  }
  await Promise.all(checks);
};

export const listNotes = async (
  ownerId,
  { search = '', filter = 'all', leadId = '', contactId = '', dealId = '', sortBy = '', sortDir = 'desc', limit = 25, offset = 0 }
) => {
  const params = [ownerId];
  let whereSql = 'WHERE n.owner_id = $1';

  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    whereSql += ` AND n.content ILIKE $${params.length}`;
  }

  if (filter === 'pinned') {
    whereSql += ' AND n.pinned = TRUE';
  } else if (filter === 'linked') {
    whereSql += ' AND (n.lead_id IS NOT NULL OR n.contact_id IS NOT NULL OR n.deal_id IS NOT NULL)';
  } else if (filter === 'unlinked') {
    whereSql += ' AND n.lead_id IS NULL AND n.contact_id IS NULL AND n.deal_id IS NULL';
  }

  if (leadId) {
    params.push(leadId);
    whereSql += ` AND n.lead_id = $${params.length}`;
  }
  if (contactId) {
    params.push(contactId);
    whereSql += ` AND n.contact_id = $${params.length}`;
  }
  if (dealId) {
    params.push(dealId);
    whereSql += ` AND n.deal_id = $${params.length}`;
  }

  const orderBySql = resolveNoteSort(sortBy, sortDir);

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM notes n ${whereSql}`,
    params
  );

  const dataParams = [...params, limit, offset];
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const { rows } = await query(
    `SELECT n.*,
            l.name AS lead_name,
            c.name AS contact_name,
            d.title AS deal_title
     FROM notes n
     LEFT JOIN leads l ON l.id = n.lead_id AND l.owner_id = $1
     LEFT JOIN contacts c ON c.id = n.contact_id AND c.owner_id = $1
     LEFT JOIN deals d ON d.id = n.deal_id AND d.owner_id = $1
     ${whereSql}
     ORDER BY ${orderBySql}
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    dataParams
  );

  const summaryRes = await query(
    `SELECT COUNT(*)::int AS total_notes,
            COUNT(*) FILTER (WHERE pinned = TRUE)::int AS pinned_notes,
            COUNT(*) FILTER (WHERE lead_id IS NOT NULL OR contact_id IS NOT NULL OR deal_id IS NOT NULL)::int AS linked_notes,
            COUNT(*) FILTER (WHERE lead_id IS NULL AND contact_id IS NULL AND deal_id IS NULL)::int AS unlinked_notes
     FROM notes
     WHERE owner_id = $1`,
    [ownerId]
  );

  return {
    rows,
    total: countRes.rows[0]?.total || 0,
    summary: summaryRes.rows[0],
  };
};

export const findNoteById = async (ownerId, id) => {
  const { rows } = await query(
    `SELECT n.*,
            l.name AS lead_name,
            c.name AS contact_name,
            d.title AS deal_title
     FROM notes n
     LEFT JOIN leads l ON l.id = n.lead_id AND l.owner_id = $1
     LEFT JOIN contacts c ON c.id = n.contact_id AND c.owner_id = $1
     LEFT JOIN deals d ON d.id = n.deal_id AND d.owner_id = $1
     WHERE n.id = $2 AND n.owner_id = $1`,
    [ownerId, id]
  );
  return rows[0] || null;
};

export const createNote = async (ownerId, data) => {
  await verifyNoteLinks(ownerId, data);

  const { rows } = await query(
    `INSERT INTO notes (owner_id, content, pinned, lead_id, contact_id, deal_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      ownerId,
      data.content.trim(),
      Boolean(data.pinned),
      data.lead_id || null,
      data.contact_id || null,
      data.deal_id || null,
    ]
  );
  return findNoteById(ownerId, rows[0].id);
};

export const updateNote = async (ownerId, id, data) => {
  await verifyNoteLinks(ownerId, data);

  const { rows } = await query(
    `UPDATE notes
     SET content = $3,
         pinned = $4,
         lead_id = $5,
         contact_id = $6,
         deal_id = $7,
         updated_at = NOW()
     WHERE id = $2 AND owner_id = $1
     RETURNING id`,
    [
      ownerId,
      id,
      data.content.trim(),
      Boolean(data.pinned),
      data.lead_id || null,
      data.contact_id || null,
      data.deal_id || null,
    ]
  );
  if (rows.length === 0) return null;
  return findNoteById(ownerId, rows[0].id);
};

export const toggleNotePin = async (ownerId, id) => {
  const { rows } = await query(
    `UPDATE notes
     SET pinned = NOT pinned,
         updated_at = NOW()
     WHERE id = $2 AND owner_id = $1
     RETURNING id`,
    [ownerId, id]
  );
  if (rows.length === 0) return null;
  return findNoteById(ownerId, rows[0].id);
};

export const deleteNote = async (ownerId, id) => {
  const { rows } = await query(
    `DELETE FROM notes
     WHERE id = $2 AND owner_id = $1
     RETURNING id`,
    [ownerId, id]
  );
  return rows[0] || null;
};
