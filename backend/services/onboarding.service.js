/**
 * Spawns one Onboarding Project ('Planning', +30 days, 20 budget hours) and
 * 3 milestone tasks (+3, +14, +28 days) inside the caller's Deal-Won transaction.
 * Idempotent per deal_id so moving a deal back and forth to Won never duplicates projects.
 */
export const spawnOnboardingProjectForDeal = async (client, ownerId, deal) => {
  const existing = await client.query(
    'SELECT id, name FROM projects WHERE deal_id = $1 AND owner_id = $2 LIMIT 1',
    [deal.id, ownerId]
  );

  if (existing.rows.length > 0) {
    return { created: false, project: existing.rows[0] };
  }

  const projectRes = await client.query(
    `INSERT INTO projects (
      owner_id, account_id, deal_id, name, description, status,
      budget_hours, start_date, target_end_date
     )
     VALUES (
       $1, $2, $3, $4, $5, 'Planning',
       20, CURRENT_DATE, CURRENT_DATE + 30
     )
     RETURNING *`,
    [
      ownerId,
      deal.account_id || null,
      deal.id,
      `${deal.title} - Onboarding`,
      `Auto-spawned onboarding project for won deal: ${deal.title}.`,
    ]
  );

  const project = projectRes.rows[0];

  const milestones = [
    {
      title: 'Kickoff & Fleet Requirements Review',
      startOffset: 0,
      dueOffsetDays: 3,
      description: 'Confirm fleet vehicle list, depot contacts, and rollout schedule.',
    },
    {
      title: 'GPS Hardware Provisioning & Driver Training',
      startOffset: 3,
      dueOffsetDays: 14,
      description: 'Ship and activate telematics devices and run dispatcher training.',
    },
    {
      title: 'Go-Live Audit & Handover Sign-Off',
      startOffset: 14,
      dueOffsetDays: 28,
      description: 'Verify live telemetry alerts and complete customer onboarding sign-off.',
    },
  ];

  for (const m of milestones) {
    await client.query(
      `INSERT INTO tasks (
        owner_id, title, description, start_date, due_date, status, priority,
        related_deal_id, project_id, is_milestone
       )
       VALUES (
         $1, $2, $3,
         CURRENT_DATE + $4::int,
         NOW() + ($5::int * INTERVAL '1 day'),
         'Pending', 'High', $6, $7, TRUE
       )`,
      [
        ownerId,
        m.title,
        m.description,
        m.startOffset,
        m.dueOffsetDays,
        deal.id,
        project.id,
      ]
    );
  }

  return { created: true, project };
};
