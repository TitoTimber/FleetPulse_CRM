import { query } from '../../config/db.js';
import { ApiError } from '../../utils/apiError.js';

const SORT_COLUMNS = Object.assign(Object.create(null), {
  due_date: 't.due_date',
  created_at: 't.created_at',
  updated_at: 't.updated_at',
  priority: 't.priority',
  status: 't.status',
  title: 't.title',
});

const resolveTaskSort = (sortBy, sortDir) => {
  const safeCol = Object.hasOwn(SORT_COLUMNS, sortBy) ? SORT_COLUMNS[sortBy] : 't.due_date';
  const safeDir = String(sortDir).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  return `${safeCol} ${safeDir}, t.created_at DESC`;
};

/**
 * Verifies every linked lead, contact, deal, or project belongs to ownerId.
 * Returns 404 on mismatch to block cross-tenant IDOR linking.
 */
export const verifyTaskLinks = async (
  ownerId,
  { related_lead_id, related_contact_id, related_deal_id, project_id }
) => {
  const checks = [];
  if (related_lead_id) {
    checks.push(
      query('SELECT id FROM leads WHERE id = $1 AND owner_id = $2', [related_lead_id, ownerId]).then(
        (r) => {
          if (r.rows.length === 0) throw new ApiError(404, 'Linked lead not found.');
        }
      )
    );
  }
  if (related_contact_id) {
    checks.push(
      query('SELECT id FROM contacts WHERE id = $1 AND owner_id = $2', [
        related_contact_id,
        ownerId,
      ]).then((r) => {
        if (r.rows.length === 0) throw new ApiError(404, 'Linked contact not found.');
      })
    );
  }
  if (related_deal_id) {
    checks.push(
      query('SELECT id FROM deals WHERE id = $1 AND owner_id = $2', [related_deal_id, ownerId]).then(
        (r) => {
          if (r.rows.length === 0) throw new ApiError(404, 'Linked deal not found.');
        }
      )
    );
  }
  if (project_id) {
    checks.push(
      query('SELECT id FROM projects WHERE id = $1 AND owner_id = $2', [project_id, ownerId]).then(
        (r) => {
          if (r.rows.length === 0) throw new ApiError(404, 'Linked project not found.');
        }
      )
    );
  }
  await Promise.all(checks);
};

// Compute is_overdue at read time from status and due_date rather than storing stale state.
const TASK_SELECT = `
  SELECT t.*,
         (t.status != 'Completed' AND t.due_date < NOW()) AS is_overdue,
         l.name AS lead_name,
         c.name AS contact_name,
         d.title AS deal_title,
         p.name AS project_name
  FROM tasks t
  LEFT JOIN leads l ON l.id = t.related_lead_id AND l.owner_id = $1
  LEFT JOIN contacts c ON c.id = t.related_contact_id AND c.owner_id = $1
  LEFT JOIN deals d ON d.id = t.related_deal_id AND d.owner_id = $1
  LEFT JOIN projects p ON p.id = t.project_id AND p.owner_id = $1
`;

export const listTasks = async (
  ownerId,
  { search = '', status = '', priority = '', projectId = '', overdueOnly = false, sortBy = 'due_date', sortDir = 'asc', limit = 25, offset = 0 }
) => {
  const params = [ownerId];
  let whereSql = 'WHERE t.owner_id = $1';

  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    whereSql += ` AND (t.title ILIKE $${idx} OR COALESCE(t.description, '') ILIKE $${idx})`;
  }

  if (status) {
    params.push(status);
    whereSql += ` AND t.status = $${params.length}`;
  }

  if (priority) {
    params.push(priority);
    whereSql += ` AND t.priority = $${params.length}`;
  }

  if (projectId) {
    params.push(projectId);
    whereSql += ` AND t.project_id = $${params.length}`;
  }

  if (overdueOnly) {
    whereSql += ` AND t.status != 'Completed' AND t.due_date < NOW()`;
  }

  const orderBySql = resolveTaskSort(sortBy, sortDir);

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM tasks t ${whereSql}`,
    params
  );

  const dataParams = [...params, limit, offset];
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const { rows } = await query(
    `${TASK_SELECT}
     ${whereSql}
     ORDER BY ${orderBySql}
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    dataParams
  );

  const summaryRes = await query(
    `SELECT COUNT(*)::int AS total_tasks,
            COUNT(*) FILTER (WHERE status != 'Completed')::int AS pending_tasks,
            COUNT(*) FILTER (WHERE status != 'Completed' AND due_date < NOW())::int AS overdue_tasks,
            COUNT(*) FILTER (WHERE status = 'Completed')::int AS completed_tasks
     FROM tasks
     WHERE owner_id = $1`,
    [ownerId]
  );

  return {
    rows,
    total: countRes.rows[0]?.total || 0,
    summary: summaryRes.rows[0],
  };
};

export const findTaskById = async (ownerId, id) => {
  const { rows } = await query(
    `${TASK_SELECT}
     WHERE t.id = $2 AND t.owner_id = $1`,
    [ownerId, id]
  );
  return rows[0] || null;
};

export const createTask = async (ownerId, data) => {
  await verifyTaskLinks(ownerId, data);

  // completed_at is strictly server-authoritative.
  const isCompleted = data.status === 'Completed';
  const { rows } = await query(
    `INSERT INTO tasks (
      owner_id, title, description, start_date, due_date, status, priority,
      related_lead_id, related_contact_id, related_deal_id, project_id, is_milestone, completed_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, CASE WHEN $6::task_status = 'Completed' THEN NOW() ELSE NULL END)
     RETURNING id`,
    [
      ownerId,
      data.title.trim(),
      data.description ? data.description.trim() : null,
      data.start_date || null,
      data.due_date,
      isCompleted ? 'Completed' : data.status || 'Pending',
      data.priority || 'Medium',
      data.related_lead_id || null,
      data.related_contact_id || null,
      data.related_deal_id || null,
      data.project_id || null,
      Boolean(data.is_milestone),
    ]
  );

  return findTaskById(ownerId, rows[0].id);
};

export const updateTask = async (ownerId, id, data) => {
  await verifyTaskLinks(ownerId, data);

  // Stamp completed_at server-side on transition to Completed; clear to NULL when reopened.
  const { rows } = await query(
    `UPDATE tasks
     SET title = $3,
         description = $4,
         start_date = $5,
         due_date = $6,
         status = $7::task_status,
         priority = $8::priority_level,
         related_lead_id = $9,
         related_contact_id = $10,
         related_deal_id = $11,
         project_id = $12,
         is_milestone = $13,
         completed_at = CASE
           WHEN $7::task_status = 'Completed' THEN COALESCE(completed_at, NOW())
           ELSE NULL
         END,
         updated_at = NOW()
     WHERE id = $2 AND owner_id = $1
     RETURNING id`,
    [
      ownerId,
      id,
      data.title.trim(),
      data.description ? data.description.trim() : null,
      data.start_date || null,
      data.due_date,
      data.status,
      data.priority,
      data.related_lead_id || null,
      data.related_contact_id || null,
      data.related_deal_id || null,
      data.project_id || null,
      Boolean(data.is_milestone),
    ]
  );

  if (rows.length === 0) return null;
  return findTaskById(ownerId, rows[0].id);
};

export const deleteTask = async (ownerId, id) => {
  const { rows } = await query(
    `DELETE FROM tasks
     WHERE id = $2 AND owner_id = $1
     RETURNING id`,
    [ownerId, id]
  );
  return rows[0] || null;
};
