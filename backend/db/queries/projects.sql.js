import { query } from '../../config/db.js';
import { ApiError } from '../../utils/apiError.js';

const SORT_COLUMNS = Object.assign(Object.create(null), {
  created_at: 'p.created_at',
  updated_at: 'p.updated_at',
  start_date: 'p.start_date',
  target_end_date: 'p.target_end_date',
  name: 'p.name',
  status: 'p.status',
  budget_hours: 'p.budget_hours',
});

const resolveProjectSort = (sortBy, sortDir) => {
  const safeCol = Object.hasOwn(SORT_COLUMNS, sortBy) ? SORT_COLUMNS[sortBy] : 'p.created_at';
  const safeDir = String(sortDir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  return `${safeCol} ${safeDir}, p.id ASC`;
};

const verifyProjectLinks = async (ownerId, { account_id, deal_id }) => {
  if (account_id) {
    const acc = await query('SELECT id FROM accounts WHERE id = $1 AND owner_id = $2', [
      account_id,
      ownerId,
    ]);
    if (acc.rows.length === 0) throw new ApiError(404, 'Linked account not found.');
  }
  if (deal_id) {
    const deal = await query('SELECT id FROM deals WHERE id = $1 AND owner_id = $2', [
      deal_id,
      ownerId,
    ]);
    if (deal.rows.length === 0) throw new ApiError(404, 'Linked deal not found.');
  }
};

export const listProjects = async (
  ownerId,
  { search = '', status = '', accountId = '', sortBy = 'created_at', sortDir = 'desc', limit = 25, offset = 0 }
) => {
  const params = [ownerId];
  let whereSql = 'WHERE p.owner_id = $1';

  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    whereSql += ` AND (p.name ILIKE $${idx} OR COALESCE(a.name, '') ILIKE $${idx})`;
  }

  if (status) {
    params.push(status);
    whereSql += ` AND p.status = $${params.length}`;
  }

  if (accountId) {
    params.push(accountId);
    whereSql += ` AND p.account_id = $${params.length}`;
  }

  const orderBySql = resolveProjectSort(sortBy, sortDir);

  const countRes = await query(
    `SELECT COUNT(*)::int AS total
     FROM projects p
     LEFT JOIN accounts a ON a.id = p.account_id AND a.owner_id = $1
     ${whereSql}`,
    params
  );

  const dataParams = [...params, limit, offset];
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const { rows } = await query(
    `SELECT p.*,
            a.name AS account_name,
            d.title AS deal_title,
            COALESCE((SELECT SUM(te.duration_minutes)::int FROM time_entries te WHERE te.project_id = p.id AND te.owner_id = $1), 0) AS logged_minutes,
            COALESCE((SELECT SUM(te.duration_minutes)::int FROM time_entries te WHERE te.project_id = p.id AND te.owner_id = $1 AND te.is_billable = TRUE), 0) AS billable_minutes,
            COALESCE((SELECT COUNT(*)::int FROM tasks t WHERE t.project_id = p.id AND t.owner_id = $1 AND t.is_milestone = TRUE), 0) AS milestone_count,
            COALESCE((SELECT COUNT(*)::int FROM tasks t WHERE t.project_id = p.id AND t.owner_id = $1 AND t.is_milestone = TRUE AND t.status = 'Completed'), 0) AS completed_milestone_count
     FROM projects p
     LEFT JOIN accounts a ON a.id = p.account_id AND a.owner_id = $1
     LEFT JOIN deals d ON d.id = p.deal_id AND d.owner_id = $1
     ${whereSql}
     ORDER BY ${orderBySql}
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    dataParams
  );

  return {
    rows,
    total: countRes.rows[0]?.total || 0,
  };
};

export const findProjectById = async (ownerId, id) => {
  const { rows } = await query(
    `SELECT p.*,
            a.name AS account_name,
            d.title AS deal_title
     FROM projects p
     LEFT JOIN accounts a ON a.id = p.account_id AND a.owner_id = $1
     LEFT JOIN deals d ON d.id = p.deal_id AND d.owner_id = $1
     WHERE p.id = $2 AND p.owner_id = $1`,
    [ownerId, id]
  );

  const project = rows[0];
  if (!project) return null;

  const [tasksRes, entriesRes] = await Promise.all([
    query(
      `SELECT t.*,
              (t.status != 'Completed' AND t.due_date < NOW()) AS is_overdue
       FROM tasks t
       WHERE t.project_id = $1 AND t.owner_id = $2
       ORDER BY t.is_milestone DESC, t.due_date ASC`,
      [id, ownerId]
    ),
    query(
      `SELECT te.*, t.title AS task_title
       FROM time_entries te
       LEFT JOIN tasks t ON t.id = te.task_id AND t.owner_id = $2
       WHERE te.project_id = $1 AND te.owner_id = $2
       ORDER BY te.started_at DESC`,
      [id, ownerId]
    ),
  ]);

  let totalMinutes = 0;
  let billableMinutes = 0;
  let billablePaise = 0;

  for (const entry of entriesRes.rows) {
    totalMinutes += Number(entry.duration_minutes || 0);
    if (entry.is_billable) {
      billableMinutes += Number(entry.duration_minutes || 0);
      billablePaise += Math.round(
        (Number(entry.duration_minutes || 0) / 60) * Number(entry.hourly_rate_paise_snapshot || 0)
      );
    }
  }

  return {
    ...project,
    tasks: tasksRes.rows,
    time_entries: entriesRes.rows,
    hours_summary: {
      total_minutes: totalMinutes,
      billable_minutes: billableMinutes,
      billable_paise: billablePaise,
    },
  };
};

export const createProject = async (ownerId, data) => {
  await verifyProjectLinks(ownerId, data);

  const { rows } = await query(
    `INSERT INTO projects (
      owner_id, account_id, deal_id, name, description, status, budget_hours, start_date, target_end_date
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id`,
    [
      ownerId,
      data.account_id || null,
      data.deal_id || null,
      data.name.trim(),
      data.description ? data.description.trim() : null,
      data.status || 'Planning',
      data.budget_hours ?? 0,
      data.start_date,
      data.target_end_date,
    ]
  );
  return findProjectById(ownerId, rows[0].id);
};

export const updateProject = async (ownerId, id, data) => {
  await verifyProjectLinks(ownerId, data);

  const { rows } = await query(
    `UPDATE projects
     SET account_id = $3,
         deal_id = $4,
         name = $5,
         description = $6,
         status = $7::project_status,
         budget_hours = $8,
         start_date = $9,
         target_end_date = $10,
         updated_at = NOW()
     WHERE id = $2 AND owner_id = $1
     RETURNING id`,
    [
      ownerId,
      id,
      data.account_id || null,
      data.deal_id || null,
      data.name.trim(),
      data.description ? data.description.trim() : null,
      data.status,
      data.budget_hours ?? 0,
      data.start_date,
      data.target_end_date,
    ]
  );

  if (rows.length === 0) return null;
  return findProjectById(ownerId, rows[0].id);
};

export const deleteProject = async (ownerId, id) => {
  const { rows } = await query(
    `DELETE FROM projects
     WHERE id = $2 AND owner_id = $1
     RETURNING id`,
    [ownerId, id]
  );
  return rows[0] || null;
};
