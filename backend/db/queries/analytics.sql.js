import { query } from '../../config/db.js';

export const PIPELINE_GOAL_PAISE = 400000000;

export const getAnalyticsOverview = async (ownerId) => {
  const [
    dealSummaryRes,
    stageFunnelRes,
    revenueTrendRes,
    topOpenDealsRes,
    leadsMonthlyRes,
    leadsAnnualRes,
    recentLeadsRes,
    leadsBySourceRes,
    followUpsRes,
    topContactsRes,
  ] = await Promise.all([
    query(
      `SELECT
         COALESCE(SUM(value_paise) FILTER (WHERE stage NOT IN ('Won', 'Lost')), 0)::text AS open_pipeline_paise,
         COALESCE(SUM(value_paise) FILTER (WHERE stage = 'Won'), 0)::text AS total_won_paise,
         COALESCE(SUM(value_paise) FILTER (
           WHERE stage = 'Won'
             AND COALESCE(actual_close_date, updated_at::date) >= CURRENT_DATE - 7
         ), 0)::text AS weekly_won_paise,
         COUNT(*) FILTER (WHERE stage NOT IN ('Won', 'Lost'))::int AS open_deals_count,
         COUNT(*) FILTER (WHERE stage = 'Won')::int AS won_count,
         COUNT(*) FILTER (WHERE stage = 'Lost')::int AS lost_count,
         CASE
           WHEN COUNT(*) FILTER (WHERE stage IN ('Won', 'Lost')) = 0 THEN 0
           ELSE ROUND(
             (COUNT(*) FILTER (WHERE stage = 'Won')::numeric /
              COUNT(*) FILTER (WHERE stage IN ('Won', 'Lost'))) * 100,
             1
           )
         END::float AS win_rate
       FROM deals
       WHERE owner_id = $1`,
      [ownerId]
    ),
    query(
      `SELECT s.stage::text AS stage,
              COUNT(d.id)::int AS count,
              COALESCE(SUM(d.value_paise), 0)::text AS total_paise
       FROM UNNEST(ARRAY['New', 'Qualified', 'Proposal', 'Won', 'Lost']::pipeline_stage[]) WITH ORDINALITY AS s(stage, ord)
       LEFT JOIN deals d
         ON d.stage = s.stage AND d.owner_id = $1
       GROUP BY s.stage, s.ord
       ORDER BY s.ord ASC`,
      [ownerId]
    ),
    query(
      `WITH months AS (
         SELECT generate_series(
           date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
           date_trunc('month', CURRENT_DATE),
           INTERVAL '1 month'
         ) AS month_start
       )
       SELECT to_char(m.month_start, 'Mon YY') AS label,
              to_char(m.month_start, 'YYYY-MM') AS month_key,
              COALESCE(SUM(d.value_paise), 0)::text AS won_paise,
              COUNT(d.id)::int AS deals_won
       FROM months m
       LEFT JOIN deals d
         ON d.owner_id = $1
        AND d.stage = 'Won'
        AND date_trunc('month', COALESCE(d.actual_close_date::timestamp, d.updated_at)) = m.month_start
       GROUP BY m.month_start
       ORDER BY m.month_start ASC`,
      [ownerId]
    ),
    query(
      `SELECT d.id, d.title, d.stage, d.priority, d.value_paise::text AS value_paise,
              d.expected_close_date, a.name AS account_name
       FROM deals d
       LEFT JOIN accounts a ON a.id = d.account_id AND a.owner_id = $1
       WHERE d.owner_id = $1 AND d.stage NOT IN ('Won', 'Lost')
       ORDER BY d.value_paise DESC, d.created_at DESC
       LIMIT 5`,
      [ownerId]
    ),
    query(
      `WITH months AS (
         SELECT generate_series(
           date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
           date_trunc('month', CURRENT_DATE),
           INTERVAL '1 month'
         ) AS month_start
       )
       SELECT to_char(m.month_start, 'Mon YY') AS label,
              COUNT(l.id)::int AS count,
              COALESCE(SUM(l.value_paise), 0)::text AS value_paise
       FROM months m
       LEFT JOIN leads l
         ON l.owner_id = $1
        AND date_trunc('month', l.created_at) = m.month_start
       GROUP BY m.month_start
       ORDER BY m.month_start ASC`,
      [ownerId]
    ),
    query(
      `WITH months AS (
         SELECT generate_series(
           date_trunc('month', CURRENT_DATE) - INTERVAL '11 months',
           date_trunc('month', CURRENT_DATE),
           INTERVAL '1 month'
         ) AS month_start
       )
       SELECT to_char(m.month_start, 'Mon YY') AS label,
              COUNT(l.id)::int AS count,
              COALESCE(SUM(l.value_paise), 0)::text AS value_paise
       FROM months m
       LEFT JOIN leads l
         ON l.owner_id = $1
        AND date_trunc('month', l.created_at) = m.month_start
       GROUP BY m.month_start
       ORDER BY m.month_start ASC`,
      [ownerId]
    ),
    query(
      `SELECT id, name, email, company, status, priority, value_paise::text AS value_paise, updated_at
       FROM leads
       WHERE owner_id = $1
       ORDER BY updated_at DESC
       LIMIT 6`,
      [ownerId]
    ),
    query(
      `SELECT source,
              COUNT(*)::int AS count,
              COALESCE(SUM(value_paise), 0)::text AS value_paise
       FROM leads
       WHERE owner_id = $1
       GROUP BY source
       ORDER BY count DESC, source ASC`,
      [ownerId]
    ),
    query(
      `SELECT t.id, t.title, t.due_date, t.status, t.priority,
              (t.status != 'Completed' AND t.due_date < NOW()) AS is_overdue,
              d.title AS deal_title
       FROM tasks t
       LEFT JOIN deals d ON d.id = t.related_deal_id AND d.owner_id = $1
       WHERE t.owner_id = $1 AND t.status != 'Completed'
       ORDER BY t.due_date ASC
       LIMIT 6`,
      [ownerId]
    ),
    query(
      `SELECT c.id, c.name, c.email, c.title, c.company, c.favorite, a.name AS account_name
       FROM contacts c
       LEFT JOIN accounts a ON a.id = c.account_id AND a.owner_id = $1
       WHERE c.owner_id = $1 AND c.favorite = TRUE
       ORDER BY c.name ASC
       LIMIT 8`,
      [ownerId]
    ),
  ]);

  const summary = dealSummaryRes.rows[0] || {};
  const openPipelinePaise = Number(summary.open_pipeline_paise || 0);

  return {
    pipelineGoalPaise: PIPELINE_GOAL_PAISE,
    dealsSummary: {
      openPipelinePaise,
      totalWonPaise: Number(summary.total_won_paise || 0),
      weeklyWonPaise: Number(summary.weekly_won_paise || 0),
      openDealsCount: Number(summary.open_deals_count || 0),
      wonCount: Number(summary.won_count || 0),
      lostCount: Number(summary.lost_count || 0),
      winRate: Number(summary.win_rate || 0),
      goalProgressPct:
        PIPELINE_GOAL_PAISE > 0
          ? Math.min(100, Math.round((openPipelinePaise / PIPELINE_GOAL_PAISE) * 100))
          : 0,
    },
    pipelineByStage: stageFunnelRes.rows.map((r) => ({
      stage: r.stage,
      count: r.count,
      totalPaise: Number(r.total_paise || 0),
    })),
    revenueTrend6m: revenueTrendRes.rows.map((r) => ({
      label: r.label,
      monthKey: r.month_key,
      wonPaise: Number(r.won_paise || 0),
      dealsWon: r.deals_won,
    })),
    topOpenDeals: topOpenDealsRes.rows.map((r) => ({
      ...r,
      value_paise: Number(r.value_paise || 0),
    })),
    leadsEngagement: {
      monthly: leadsMonthlyRes.rows.map((r) => ({
        label: r.label,
        count: r.count,
        valuePaise: Number(r.value_paise || 0),
      })),
      annual: leadsAnnualRes.rows.map((r) => ({
        label: r.label,
        count: r.count,
        valuePaise: Number(r.value_paise || 0),
      })),
    },
    recentLeads: recentLeadsRes.rows.map((r) => ({
      ...r,
      value_paise: Number(r.value_paise || 0),
    })),
    leadsBySource: leadsBySourceRes.rows.map((r) => ({
      source: r.source,
      count: r.count,
      valuePaise: Number(r.value_paise || 0),
    })),
    followUps: followUpsRes.rows,
    topContacts: topContactsRes.rows,
  };
};
