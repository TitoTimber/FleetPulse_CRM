import { query } from '../../config/db.js';

const SORT_COLUMNS = Object.assign(Object.create(null), {
  created_at: 'created_at',
  updated_at: 'updated_at',
  value_paise: 'value_paise',
  name: 'name',
  company: 'company',
  status: 'status',
  priority: 'priority',
});

const resolveLeadSort = (sortBy, sortDir) => {
  const safeCol = Object.hasOwn(SORT_COLUMNS, sortBy) ? SORT_COLUMNS[sortBy] : 'created_at';
  const safeDir = String(sortDir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  return { safeCol, safeDir };
};

const buildLeadWhere = (ownerId, { search = '', status = '', priority = '', source = '' }) => {
  const params = [ownerId];
  let whereSql = 'WHERE owner_id = $1';

  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    whereSql += ` AND (name || ' ' || email || ' ' || company) ILIKE $${params.length}`;
  }

  if (status) {
    params.push(status);
    whereSql += ` AND status = $${params.length}`;
  }

  if (priority) {
    params.push(priority);
    whereSql += ` AND priority = $${params.length}`;
  }

  if (source) {
    params.push(source);
    whereSql += ` AND source = $${params.length}`;
  }

  return { params, whereSql };
};

export const listLeads = async (
  ownerId,
  { search = '', status = '', priority = '', source = '', sortBy = 'created_at', sortDir = 'desc', limit = 25, offset = 0 }
) => {
  const { params, whereSql } = buildLeadWhere(ownerId, { search, status, priority, source });

  const { safeCol, safeDir } = resolveLeadSort(sortBy, sortDir);

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM leads ${whereSql}`,
    params
  );

  const dataParams = [...params, limit, offset];
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const { rows } = await query(
    `SELECT *
     FROM leads
     ${whereSql}
     ORDER BY ${safeCol} ${safeDir}, id ASC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    dataParams
  );

  // Compute lead KPIs scoped to the authenticated owner.
  const kpiRes = await query(
    `SELECT COUNT(*)::int AS total_leads,
            COALESCE(SUM(value_paise) FILTER (WHERE is_converted = FALSE AND status NOT IN ('Won', 'Lost')), 0)::text AS open_leads_value_paise,
            COALESCE(SUM(value_paise) FILTER (WHERE is_converted = TRUE OR status = 'Won'), 0)::text AS converted_won_value_paise,
            COALESCE(ROUND(AVG(value_paise)), 0)::text AS avg_lead_value_paise
     FROM leads
     WHERE owner_id = $1`,
    [ownerId]
  );

  const stageCountsRes = await query(
    `SELECT status, COUNT(*)::int AS count
     FROM leads
     WHERE owner_id = $1
     GROUP BY status`,
    [ownerId]
  );

  const stageCounts = { New: 0, Qualified: 0, Proposal: 0, Won: 0, Lost: 0 };
  for (const row of stageCountsRes.rows) {
    stageCounts[row.status] = row.count;
  }

  const kpis = kpiRes.rows[0] || {
    total_leads: 0,
    open_leads_value_paise: '0',
    converted_won_value_paise: '0',
    avg_lead_value_paise: '0',
  };

  return {
    rows,
    total: countRes.rows[0]?.total || 0,
    kpis: {
      total_leads: Number(kpis.total_leads),
      open_leads_value_paise: Number(kpis.open_leads_value_paise),
      converted_won_value_paise: Number(kpis.converted_won_value_paise),
      avg_lead_value_paise: Number(kpis.avg_lead_value_paise),
    },
    stageCounts,
  };
};

export const listLeadsForExport = async (
  ownerId,
  { search = '', status = '', priority = '', source = '', sortBy = 'created_at', sortDir = 'desc' }
) => {
  const { params, whereSql } = buildLeadWhere(ownerId, { search, status, priority, source });
  const { safeCol, safeDir } = resolveLeadSort(sortBy, sortDir);

  const { rows } = await query(
    `SELECT id, name, email, phone, company, source, status, priority, value_paise, is_converted, created_at
     FROM leads
     ${whereSql}
     ORDER BY ${safeCol} ${safeDir}, id ASC`,
    params
  );
  return rows;
};

export const findLeadById = async (ownerId, id) => {
  const { rows } = await query(
    `SELECT *
     FROM leads
     WHERE id = $2 AND owner_id = $1`,
    [ownerId, id]
  );
  return rows[0] || null;
};

export const createLead = async (ownerId, data) => {
  const normalizedEmail = data.email.trim().toLowerCase();
  const status = data.status || 'New';
  const mqlAt = data.mql_at || new Date().toISOString();
  const sqlAt = data.sql_at || (status !== 'New' ? new Date().toISOString() : null);

  const { rows } = await query(
    `INSERT INTO leads (
      owner_id, name, email, phone, company, source, status, priority,
      value_paise, bant_notes, mql_at, sql_at, notes
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING *`,
    [
      ownerId,
      data.name.trim(),
      normalizedEmail,
      data.phone ? data.phone.trim() : null,
      data.company.trim(),
      data.source || 'Website',
      status,
      data.priority || 'Medium',
      data.value_paise ?? 0,
      JSON.stringify(data.bant_notes || {}),
      mqlAt,
      sqlAt,
      data.notes ? data.notes.trim() : null,
    ]
  );
  return rows[0];
};

export const updateLead = async (ownerId, id, data) => {
  const normalizedEmail = data.email.trim().toLowerCase();
  const { rows } = await query(
    `UPDATE leads
     SET name = $3,
         email = $4,
         phone = $5,
         company = $6,
         source = $7,
         status = $8,
         priority = $9,
         value_paise = $10,
         bant_notes = $11,
         mql_at = COALESCE($12, mql_at),
         sql_at = COALESCE($13, sql_at),
         notes = $14,
         updated_at = NOW()
     WHERE id = $2 AND owner_id = $1
     RETURNING *`,
    [
      ownerId,
      id,
      data.name.trim(),
      normalizedEmail,
      data.phone ? data.phone.trim() : null,
      data.company.trim(),
      data.source,
      data.status,
      data.priority,
      data.value_paise,
      JSON.stringify(data.bant_notes || {}),
      data.mql_at || null,
      data.sql_at || null,
      data.notes ? data.notes.trim() : null,
    ]
  );
  return rows[0] || null;
};

export const deleteLead = async (ownerId, id) => {
  const { rows } = await query(
    `DELETE FROM leads
     WHERE id = $2 AND owner_id = $1
     RETURNING id`,
    [ownerId, id]
  );
  return rows[0] || null;
};

export const bulkDeleteLeads = async (ownerId, ids) => {
  const { rows } = await query(
    `DELETE FROM leads
     WHERE owner_id = $1 AND id = ANY($2::uuid[])
     RETURNING id`,
    [ownerId, ids]
  );
  return rows.map((r) => r.id);
};
