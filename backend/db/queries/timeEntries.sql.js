import { query } from '../../config/db.js';
import { ApiError } from '../../utils/apiError.js';

const SORT_COLUMNS = Object.assign(Object.create(null), {
  started_at: 'te.started_at',
  ended_at: 'te.ended_at',
  created_at: 'te.created_at',
  duration_minutes: 'te.duration_minutes',
  hourly_rate_paise_snapshot: 'te.hourly_rate_paise_snapshot',
});

const resolveTimeSort = (sortBy, sortDir) => {
  const safeCol = Object.hasOwn(SORT_COLUMNS, sortBy) ? SORT_COLUMNS[sortBy] : 'te.started_at';
  const safeDir = String(sortDir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  return `${safeCol} ${safeDir}, te.id ASC`;
};

const verifyTimeLinks = async (ownerId, { project_id, task_id }) => {
  const proj = await query('SELECT id FROM projects WHERE id = $1 AND owner_id = $2', [
    project_id,
    ownerId,
  ]);
  if (proj.rows.length === 0) {
    throw new ApiError(404, 'Project not found.');
  }

  if (task_id) {
    const task = await query('SELECT id FROM tasks WHERE id = $1 AND owner_id = $2', [
      task_id,
      ownerId,
    ]);
    if (task.rows.length === 0) {
      throw new ApiError(404, 'Task not found.');
    }
  }
};

const computeDurationMinutes = (startedAt, endedAt) => {
  const startMs = new Date(startedAt).getTime();
  const endMs = new Date(endedAt).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    throw new ApiError(400, 'End time must be after start time.');
  }
  return Math.max(1, Math.round((endMs - startMs) / 60000));
};

export const listTimeEntries = async (
  ownerId,
  { projectId = '', billableOnly = null, sortBy = 'started_at', sortDir = 'desc', limit = 25, offset = 0 }
) => {
  const params = [ownerId];
  let whereSql = 'WHERE te.owner_id = $1';

  if (projectId) {
    params.push(projectId);
    whereSql += ` AND te.project_id = $${params.length}`;
  }

  if (billableOnly === true) {
    whereSql += ' AND te.is_billable = TRUE';
  } else if (billableOnly === false) {
    whereSql += ' AND te.is_billable = FALSE';
  }

  const orderBySql = resolveTimeSort(sortBy, sortDir);

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM time_entries te ${whereSql}`,
    params
  );

  const dataParams = [...params, limit, offset];
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const { rows } = await query(
    `SELECT te.*,
            p.name AS project_name,
            t.title AS task_title
     FROM time_entries te
     JOIN projects p ON p.id = te.project_id AND p.owner_id = $1
     LEFT JOIN tasks t ON t.id = te.task_id AND t.owner_id = $1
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

export const findTimeEntryById = async (ownerId, id) => {
  const { rows } = await query(
    `SELECT te.*, p.name AS project_name, t.title AS task_title
     FROM time_entries te
     JOIN projects p ON p.id = te.project_id AND p.owner_id = $1
     LEFT JOIN tasks t ON t.id = te.task_id AND t.owner_id = $1
     WHERE te.id = $2 AND te.owner_id = $1`,
    [ownerId, id]
  );
  return rows[0] || null;
};

export const createTimeEntry = async (ownerId, data) => {
  await verifyTimeLinks(ownerId, data);

  // Server computes duration_minutes from started_at and ended_at, and snapshots the hourly rate.
  const durationMinutes = computeDurationMinutes(data.started_at, data.ended_at);
  const isBillable = data.is_billable !== false;
  const rateSnapshot = isBillable ? data.hourly_rate_paise_snapshot ?? 0 : 0;

  const { rows } = await query(
    `INSERT INTO time_entries (
      owner_id, project_id, task_id, description, started_at, ended_at,
      duration_minutes, is_billable, hourly_rate_paise_snapshot
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id`,
    [
      ownerId,
      data.project_id,
      data.task_id || null,
      data.description ? data.description.trim() : null,
      data.started_at,
      data.ended_at,
      durationMinutes,
      isBillable,
      rateSnapshot,
    ]
  );

  return findTimeEntryById(ownerId, rows[0].id);
};

export const updateTimeEntry = async (ownerId, id, data) => {
  const existing = await findTimeEntryById(ownerId, id);
  if (!existing) return null;

  await verifyTimeLinks(ownerId, data);
  const durationMinutes = computeDurationMinutes(data.started_at, data.ended_at);
  const isBillable = data.is_billable !== false;
  const rateSnapshot = isBillable ? data.hourly_rate_paise_snapshot ?? existing.hourly_rate_paise_snapshot : 0;

  await query(
    `UPDATE time_entries
     SET project_id = $3,
         task_id = $4,
         description = $5,
         started_at = $6,
         ended_at = $7,
         duration_minutes = $8,
         is_billable = $9,
         hourly_rate_paise_snapshot = $10
     WHERE id = $2 AND owner_id = $1`,
    [
      ownerId,
      id,
      data.project_id,
      data.task_id || null,
      data.description ? data.description.trim() : null,
      data.started_at,
      data.ended_at,
      durationMinutes,
      isBillable,
      rateSnapshot,
    ]
  );

  return findTimeEntryById(ownerId, id);
};

export const deleteTimeEntry = async (ownerId, id) => {
  const existing = await findTimeEntryById(ownerId, id);
  if (!existing) return null;

  const { rows } = await query(
    `DELETE FROM time_entries
     WHERE id = $2 AND owner_id = $1
     RETURNING id`,
    [ownerId, id]
  );
  return rows[0] || null;
};
