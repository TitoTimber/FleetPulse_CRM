import { query, withTransaction } from '../../config/db.js';
import { spawnOnboardingProjectForDeal } from '../../services/onboarding.service.js';
import { ApiError } from '../../utils/apiError.js';

const SORT_COLUMNS = Object.assign(Object.create(null), {
  board_order: 'd.board_order',
  created_at: 'd.created_at',
  updated_at: 'd.updated_at',
  value_paise: 'd.value_paise',
  title: 'd.title',
  stage: 'd.stage',
  priority: 'd.priority',
});

const resolveDealSort = (sortBy, sortDir) => {
  const safeCol = Object.hasOwn(SORT_COLUMNS, sortBy) ? SORT_COLUMNS[sortBy] : 'd.board_order';
  const safeDir = String(sortDir).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  return { safeCol, safeDir };
};

export const listDeals = async (
  ownerId,
  { search = '', stage = '', priority = '', accountId = '', sortBy = 'board_order', sortDir = 'asc', limit = 25, offset = 0 }
) => {
  const params = [ownerId];
  let whereSql = 'WHERE d.owner_id = $1';

  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    whereSql += ` AND (d.title ILIKE $${idx} OR COALESCE(a.name, '') ILIKE $${idx})`;
  }

  if (stage) {
    params.push(stage);
    whereSql += ` AND d.stage = $${params.length}`;
  }

  if (priority) {
    params.push(priority);
    whereSql += ` AND d.priority = $${params.length}`;
  }

  if (accountId) {
    params.push(accountId);
    whereSql += ` AND d.account_id = $${params.length}`;
  }

  const { safeCol, safeDir } = resolveDealSort(sortBy, sortDir);

  const countRes = await query(
    `SELECT COUNT(*)::int AS total
     FROM deals d
     LEFT JOIN accounts a ON a.id = d.account_id AND a.owner_id = $1
     ${whereSql}`,
    params
  );

  const dataParams = [...params, limit, offset];
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const { rows } = await query(
    `SELECT d.*, a.name AS account_name
     FROM deals d
     LEFT JOIN accounts a ON a.id = d.account_id AND a.owner_id = $1
     ${whereSql}
     ORDER BY ${safeCol} ${safeDir}, d.created_at DESC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    dataParams
  );

  const stageTotalsRes = await query(
    `SELECT stage,
            COUNT(*)::int AS count,
            COALESCE(SUM(value_paise), 0)::text AS total_paise
     FROM deals
     WHERE owner_id = $1
     GROUP BY stage`,
    [ownerId]
  );

  const stageTotals = {
    New: { count: 0, total_paise: 0 },
    Qualified: { count: 0, total_paise: 0 },
    Proposal: { count: 0, total_paise: 0 },
    Won: { count: 0, total_paise: 0 },
    Lost: { count: 0, total_paise: 0 },
  };
  for (const r of stageTotalsRes.rows) {
    stageTotals[r.stage] = {
      count: r.count,
      total_paise: Number(r.total_paise || 0),
    };
  }

  return {
    rows,
    total: countRes.rows[0]?.total || 0,
    stageTotals,
  };
};

export const findDealById = async (ownerId, id) => {
  const { rows } = await query(
    `SELECT d.*,
            a.name AS account_name,
            l.name AS lead_name
     FROM deals d
     LEFT JOIN accounts a ON a.id = d.account_id AND a.owner_id = $1
     LEFT JOIN leads l ON l.id = d.lead_id AND l.owner_id = $1
     WHERE d.id = $2 AND d.owner_id = $1`,
    [ownerId, id]
  );

  const deal = rows[0];
  if (!deal) return null;

  const [stakeholdersRes, transitionsRes] = await Promise.all([
    // Join contacts with owner_id check to guarantee multi-tenant isolation on deal_contacts.
    query(
      `SELECT c.id, c.name, c.email, c.phone, c.title, dc.role
       FROM deal_contacts dc
       JOIN contacts c ON c.id = dc.contact_id
       WHERE dc.deal_id = $1 AND c.owner_id = $2
       ORDER BY c.name ASC`,
      [id, ownerId]
    ),
    query(
      `SELECT id, from_stage, to_stage, changed_at
       FROM stage_transitions
       WHERE deal_id = $1 AND owner_id = $2
       ORDER BY changed_at DESC`,
      [id, ownerId]
    ),
  ]);

  return {
    ...deal,
    stakeholders: stakeholdersRes.rows,
    stage_transitions: transitionsRes.rows,
  };
};

export const createDeal = async (ownerId, data) => {
  return withTransaction(async (client) => {
    if (data.account_id) {
      const acc = await client.query(
        'SELECT id FROM accounts WHERE id = $1 AND owner_id = $2',
        [data.account_id, ownerId]
      );
      if (acc.rows.length === 0) {
        throw new ApiError(404, 'Account not found.');
      }
    }

    if (data.lead_id) {
      const lead = await client.query(
        'SELECT id FROM leads WHERE id = $1 AND owner_id = $2',
        [data.lead_id, ownerId]
      );
      if (lead.rows.length === 0) {
        throw new ApiError(404, 'Lead not found.');
      }
    }

    const stage = data.stage || 'New';
    const orderRes = await client.query(
      `SELECT COALESCE(MAX(board_order), -1) + 1 AS next_order
       FROM deals
       WHERE owner_id = $1 AND stage = $2`,
      [ownerId, stage]
    );
    const boardOrder = orderRes.rows[0].next_order;
    const actualCloseDate =
      stage === 'Won' ? data.actual_close_date || new Date().toISOString().slice(0, 10) : data.actual_close_date || null;

    const inserted = await client.query(
      `INSERT INTO deals (
        owner_id, account_id, lead_id, title, stage, priority, source,
        value_paise, board_order, expected_close_date, actual_close_date, notes
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        ownerId,
        data.account_id || null,
        data.lead_id || null,
        data.title.trim(),
        stage,
        data.priority || 'Medium',
        data.source || 'Website',
        data.value_paise ?? 0,
        boardOrder,
        data.expected_close_date || null,
        actualCloseDate,
        data.notes ? data.notes.trim() : null,
      ]
    );
    const deal = inserted.rows[0];

    await client.query(
      `INSERT INTO stage_transitions (owner_id, deal_id, from_stage, to_stage)
       VALUES ($1, $2, NULL, $3)`,
      [ownerId, deal.id, stage]
    );

    if (stage === 'Won') {
      await spawnOnboardingProjectForDeal(client, ownerId, deal);
    }

    return deal;
  });
};

export const updateDeal = async (ownerId, id, data) => {
  return withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT * FROM deals WHERE id = $1 AND owner_id = $2 FOR UPDATE',
      [id, ownerId]
    );
    if (existingRes.rows.length === 0) {
      return null;
    }
    const existing = existingRes.rows[0];

    if (data.account_id) {
      const acc = await client.query(
        'SELECT id FROM accounts WHERE id = $1 AND owner_id = $2',
        [data.account_id, ownerId]
      );
      if (acc.rows.length === 0) {
        throw new ApiError(404, 'Account not found.');
      }
    }

    const nextStage = data.stage || existing.stage;
    const stageChanged = nextStage !== existing.stage;

    let actualCloseDate = data.actual_close_date !== undefined ? data.actual_close_date : existing.actual_close_date;
    if (stageChanged && nextStage === 'Won') {
      actualCloseDate = new Date().toISOString().slice(0, 10);
    }

    const updatedRes = await client.query(
      `UPDATE deals
       SET account_id = $3,
           title = $4,
           stage = $5,
           priority = $6,
           source = $7,
           value_paise = $8,
           expected_close_date = $9,
           actual_close_date = $10,
           notes = $11,
           updated_at = NOW()
       WHERE id = $2 AND owner_id = $1
       RETURNING *`,
      [
        ownerId,
        id,
        data.account_id !== undefined ? data.account_id || null : existing.account_id,
        data.title.trim(),
        nextStage,
        data.priority || existing.priority,
        data.source || existing.source,
        data.value_paise ?? existing.value_paise,
        data.expected_close_date !== undefined ? data.expected_close_date || null : existing.expected_close_date,
        actualCloseDate,
        data.notes !== undefined ? (data.notes ? data.notes.trim() : null) : existing.notes,
      ]
    );

    if (stageChanged) {
      await client.query(
        `INSERT INTO stage_transitions (owner_id, deal_id, from_stage, to_stage)
         VALUES ($1, $2, $3, $4)`,
        [ownerId, id, existing.stage, nextStage]
      );
      if (nextStage === 'Won') {
        await spawnOnboardingProjectForDeal(client, ownerId, updatedRes.rows[0]);
      }
    }

    return updatedRes.rows[0];
  });
};

export const reorderDeals = async (ownerId, { dealId, targetStage, orderedIds }) => {
  return withTransaction(async (client) => {
    const dealRes = await client.query(
      'SELECT * FROM deals WHERE id = $1 AND owner_id = $2 FOR UPDATE',
      [dealId, ownerId]
    );
    if (dealRes.rows.length === 0) {
      throw new ApiError(404, 'Deal not found.');
    }
    const deal = dealRes.rows[0];

    const uniqueIds = [...new Set(orderedIds)];
    if (uniqueIds.length > 0) {
      const checkRes = await client.query(
        'SELECT id FROM deals WHERE owner_id = $1 AND id = ANY($2::uuid[])',
        [ownerId, uniqueIds]
      );
      if (checkRes.rows.length !== uniqueIds.length) {
        throw new ApiError(404, 'One or more deals were not found.');
      }
    }

    const stageChanged = deal.stage !== targetStage;
    if (stageChanged) {
      await client.query(
        `UPDATE deals
         SET stage = $3::pipeline_stage,
             actual_close_date = CASE WHEN $3::pipeline_stage = 'Won' THEN CURRENT_DATE ELSE actual_close_date END,
             updated_at = NOW()
         WHERE id = $2 AND owner_id = $1`,
        [ownerId, dealId, targetStage]
      );

      await client.query(
        `INSERT INTO stage_transitions (owner_id, deal_id, from_stage, to_stage)
         VALUES ($1, $2, $3, $4)`,
        [ownerId, dealId, deal.stage, targetStage]
      );
    }

    for (let i = 0; i < uniqueIds.length; i++) {
      await client.query(
        `UPDATE deals
         SET board_order = $3,
             updated_at = NOW()
         WHERE id = $2 AND owner_id = $1`,
        [ownerId, uniqueIds[i], i]
      );
    }

    const updatedRes = await client.query(
      'SELECT * FROM deals WHERE id = $1 AND owner_id = $2',
      [dealId, ownerId]
    );
    const updatedDeal = updatedRes.rows[0];

    if (stageChanged && targetStage === 'Won') {
      await spawnOnboardingProjectForDeal(client, ownerId, updatedDeal);
    }

    return updatedDeal;
  });
};

export const linkDealContact = async (ownerId, dealId, contactId, role = 'Stakeholder') => {
  // IDOR guard: verify BOTH the deal and the contact belong to ownerId before linking.
  const [dealCheck, contactCheck] = await Promise.all([
    query('SELECT id FROM deals WHERE id = $1 AND owner_id = $2', [dealId, ownerId]),
    query('SELECT id FROM contacts WHERE id = $1 AND owner_id = $2', [contactId, ownerId]),
  ]);

  if (dealCheck.rows.length === 0 || contactCheck.rows.length === 0) {
    throw new ApiError(404, 'Deal or contact not found.');
  }

  await query(
    `INSERT INTO deal_contacts (deal_id, contact_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (deal_id, contact_id)
     DO UPDATE SET role = EXCLUDED.role`,
    [dealId, contactId, role.trim() || 'Stakeholder']
  );
};

export const unlinkDealContact = async (ownerId, dealId, contactId) => {
  const [dealCheck, contactCheck] = await Promise.all([
    query('SELECT id FROM deals WHERE id = $1 AND owner_id = $2', [dealId, ownerId]),
    query('SELECT id FROM contacts WHERE id = $1 AND owner_id = $2', [contactId, ownerId]),
  ]);

  if (dealCheck.rows.length === 0 || contactCheck.rows.length === 0) {
    throw new ApiError(404, 'Deal or contact not found.');
  }

  await query(
    'DELETE FROM deal_contacts WHERE deal_id = $1 AND contact_id = $2',
    [dealId, contactId]
  );
};

export const deleteDeal = async (ownerId, id) => {
  const { rows } = await query(
    `DELETE FROM deals
     WHERE id = $2 AND owner_id = $1
     RETURNING id`,
    [ownerId, id]
  );
  return rows[0] || null;
};
