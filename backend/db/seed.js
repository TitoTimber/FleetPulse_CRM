import '../config/env.js';

// Production guard: aborts unless ALLOW_DEMO_SEED=true is explicitly set for a dedicated demo DB.
if (process.env.NODE_ENV === 'production') {
  if (process.env.ALLOW_DEMO_SEED === 'true') {
    console.warn(
      '[seed] WARNING: ALLOW_DEMO_SEED=true is active with NODE_ENV=production! Only use this on a dedicated demo database containing fake data.'
    );
  } else {
    console.error(
      'Refusing to seed in production. Set ALLOW_DEMO_SEED=true only for a dedicated demo database.'
    );
    process.exit(1);
  }
}

import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '../config/db.js';

const DEMO_EMAIL = 'alex@fleetpulse.io';
const DEMO_PASSWORD = 'Test@1234';

const daysFromNow = (offsetDays) => {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d;
};

const isoDate = (date) => date.toISOString().slice(0, 10);

const seed = async () => {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await withTransaction(async (client) => {
    // Find or create the local demo user
    const existingUser = await client.query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
      [DEMO_EMAIL]
    );

    let ownerId;
    if (existingUser.rows.length > 0) {
      ownerId = existingUser.rows[0].id;
      await client.query(
        `UPDATE users
         SET name = $1, email = $2, password_hash = $3, role = 'owner', company = $4, updated_at = NOW()
         WHERE id = $5`,
        ['Alex Rivera', DEMO_EMAIL.toLowerCase(), passwordHash, 'FleetPulse', ownerId]
      );
    } else {
      const inserted = await client.query(
        `INSERT INTO users (name, email, password_hash, role, company)
         VALUES ($1, $2, $3, 'owner', $4)
         RETURNING id`,
        ['Alex Rivera', DEMO_EMAIL.toLowerCase(), passwordHash, 'FleetPulse']
      );
      ownerId = inserted.rows[0].id;
    }

    // Delete only this demo user's records to keep seeding idempotent without affecting other users.
    await client.query('DELETE FROM time_entries WHERE owner_id = $1', [ownerId]);
    await client.query('DELETE FROM tasks WHERE owner_id = $1', [ownerId]);
    await client.query('DELETE FROM notes WHERE owner_id = $1', [ownerId]);
    await client.query('DELETE FROM projects WHERE owner_id = $1', [ownerId]);
    await client.query('DELETE FROM stage_transitions WHERE owner_id = $1', [ownerId]);
    await client.query(
      `DELETE FROM deal_contacts
       WHERE deal_id IN (SELECT id FROM deals WHERE owner_id = $1)`,
      [ownerId]
    );
    await client.query('DELETE FROM deals WHERE owner_id = $1', [ownerId]);
    await client.query('DELETE FROM leads WHERE owner_id = $1', [ownerId]);
    await client.query('DELETE FROM contacts WHERE owner_id = $1', [ownerId]);
    await client.query('DELETE FROM accounts WHERE owner_id = $1', [ownerId]);

    // 1. Insert 12 Accounts (including parent-child hierarchy)
    const accountSpecs = [
      { name: 'Apex Freight Systems', domain: 'apexfreight.com', industry: 'Logistics', employees: 420, website: 'https://apexfreight.com', parentIdx: null },
      { name: 'Apex Freight Midwest', domain: 'midwest.apexfreight.com', industry: 'Logistics', employees: 115, website: 'https://apexfreight.com/midwest', parentIdx: 0 },
      { name: 'BlueLine Cold Chain', domain: 'bluelinecold.io', industry: 'Refrigerated Transport', employees: 260, website: 'https://bluelinecold.io', parentIdx: null },
      { name: 'Cascade Last-Mile', domain: 'cascadelastmile.com', industry: 'Courier & Delivery', employees: 185, website: 'https://cascadelastmile.com', parentIdx: null },
      { name: 'Delta Heavy Haul', domain: 'deltaheavyhaul.com', industry: 'Construction Logistics', employees: 310, website: 'https://deltaheavyhaul.com', parentIdx: null },
      { name: 'Evergreen Waste Solutions', domain: 'evergreenwaste.org', industry: 'Municipal Fleet', employees: 540, website: 'https://evergreenwaste.org', parentIdx: null },
      { name: 'Frontier Oilfield Services', domain: 'frontieroils.com', industry: 'Energy & Field Service', employees: 670, website: 'https://frontieroils.com', parentIdx: null },
      { name: 'Harbor Drayage Group', domain: 'harbordrayage.com', industry: 'Port Logistics', employees: 140, website: 'https://harbordrayage.com', parentIdx: null },
      { name: 'Harbor Drayage Pacific', domain: 'pacific.harbordrayage.com', industry: 'Port Logistics', employees: 85, website: 'https://harbordrayage.com/pacific', parentIdx: 7 },
      { name: 'Metro Transit Authority', domain: 'metrotransit.gov', industry: 'Public Transit', employees: 920, website: 'https://metrotransit.gov', parentIdx: null },
      { name: 'NorthStar Beverage Dist.', domain: 'northstarbev.com', industry: 'Food & Beverage', employees: 230, website: 'https://northstarbev.com', parentIdx: null },
      { name: 'Summit Field HVAC', domain: 'summithvac.co', industry: 'Field Services', employees: 95, website: 'https://summithvac.co', parentIdx: null },
    ];

    const accountIds = [];
    for (const acc of accountSpecs) {
      const parentId = acc.parentIdx !== null ? accountIds[acc.parentIdx] : null;
      const res = await client.query(
        `INSERT INTO accounts (owner_id, parent_account_id, name, domain, industry, employee_count, website)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [ownerId, parentId, acc.name, acc.domain, acc.industry, acc.employees, acc.website]
      );
      accountIds.push(res.rows[0].id);
    }

    // 2. Insert 26 Contacts
    const contactSpecs = [
      ['Marcus Vance', 'mvance@apexfreight.com', '+1-312-555-0101', 0, 'VP of Fleet Operations', ['Decision Maker', 'Enterprise'], true],
      ['Elena Rostova', 'elena@apexfreight.com', '+1-312-555-0102', 0, 'Director of Procurement', ['Finance', 'Champion'], true],
      ['Caleb Brooks', 'cbrooks@midwest.apexfreight.com', '+1-312-555-0103', 1, 'Regional Fleet Manager', ['Operations'], false],
      ['Nadia Patel', 'npatel@bluelinecold.io', '+1-404-555-0104', 2, 'Chief Operating Officer', ['Decision Maker', 'Cold Chain'], true],
      ['Trevor Kim', 'tkim@bluelinecold.io', '+1-404-555-0105', 2, 'IT Telematics Lead', ['Technical', 'Champion'], false],
      ['Hannah Abbott', 'habbott@cascadelastmile.com', '+1-206-555-0106', 3, 'Head of Dispatch', ['Champion', 'Last Mile'], true],
      ['Devon Price', 'dprice@cascadelastmile.com', '+1-206-555-0107', 3, 'Controller', ['Finance'], false],
      ['Gavin Thorne', 'gthorne@deltaheavyhaul.com', '+1-713-555-0108', 4, 'Safety & Compliance Director', ['Compliance', 'Decision Maker'], true],
      ['Sophia Nguyen', 'snguyen@deltaheavyhaul.com', '+1-713-555-0109', 4, 'Fleet Maintenance Lead', ['Operations'], false],
      ['Liam OConnor', 'loconnor@evergreenwaste.org', '+1-503-555-0110', 5, 'Director of Public Works', ['Decision Maker', 'Municipal'], true],
      ['Maya Lin', 'mlin@evergreenwaste.org', '+1-503-555-0111', 5, 'Procurement Specialist', ['Finance'], false],
      ['Wyatt Mercer', 'wmercer@frontieroils.com', '+1-432-555-0112', 6, 'Field Fleet VP', ['Enterprise', 'Decision Maker'], false],
      ['Claire Bennett', 'cbennett@frontieroils.com', '+1-432-555-0113', 6, 'HSE Manager', ['Compliance'], false],
      ['Julian Reyes', 'jreyes@harbordrayage.com', '+1-562-555-0114', 7, 'Managing Director', ['Decision Maker'], false],
      ['Iris Chen', 'ichen@harbordrayage.com', '+1-562-555-0115', 7, 'Port Dispatch Manager', ['Operations'], false],
      ['Owen Gallagher', 'ogallagher@pacific.harbordrayage.com', '+1-562-555-0116', 8, 'Terminal Supervisor', ['Operations'], false],
      ['Beatrice Cole', 'bcole@metrotransit.gov', '+1-617-555-0117', 9, 'Chief Fleet Engineer', ['Technical', 'Municipal'], false],
      ['Derrick Shaw', 'dshaw@metrotransit.gov', '+1-617-555-0118', 9, 'Transit Budget Officer', ['Finance'], false],
      ['Rachel Foster', 'rfoster@northstarbev.com', '+1-612-555-0119', 10, 'Distribution Director', ['Champion'], false],
      ['Noah Alvarez', 'nalvarez@northstarbev.com', '+1-612-555-0120', 10, 'Route Analytics Lead', ['Technical'], false],
      ['Tessa Morgan', 'tmorgan@summithvac.co', '+1-303-555-0121', 11, 'Founder & GM', ['Decision Maker', 'SMB'], false],
      ['Blake Harrison', 'bharrison@summithvac.co', '+1-303-555-0122', 11, 'Service Coordinator', ['Operations'], false],
      ['Priya Nair', 'pnair@apexfreight.com', '+1-312-555-0123', 0, 'Security & Compliance Lead', ['Technical'], false],
      ['Lucas Grant', 'lgrant@bluelinecold.io', '+1-404-555-0124', 2, 'Refrigeration Fleet Supv', ['Operations'], false],
      ['Zoe Simmons', 'zsimmons@frontieroils.com', '+1-432-555-0125', 6, 'VP Finance', ['Finance'], false],
      ['Ethan Wallace', 'ewallace@northstarbev.com', '+1-612-555-0126', 10, 'Warehouse & Fleet Lead', ['Operations'], false],
    ];

    const contactIds = [];
    for (const [name, email, phone, accIdx, title, tags, favorite] of contactSpecs) {
      const company = accountSpecs[accIdx].name;
      const res = await client.query(
        `INSERT INTO contacts (owner_id, account_id, name, email, phone, company, title, tags, notes, favorite)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [
          ownerId,
          accountIds[accIdx],
          name,
          email.toLowerCase(),
          phone,
          company,
          title,
          tags,
          `Primary contact for ${company} (${title}).`,
          favorite,
        ]
      );
      contactIds.push(res.rows[0].id);
    }

    // 3. Insert 25 Deals (across all 5 stages, spread over 6 months; ₹50,000 to ₹25,00,000)
    const dealSpecs = [
      // Won (7 deals across 6 months, including 2 in last 7 days)
      { title: 'Apex Freight 120-Truck Rollout', accIdx: 0, stage: 'Won', priority: 'High', source: 'Referral', value: 180000000, daysAgo: 4, expectedOffset: -4, actualOffset: -4, contactIdxs: [0, 1] },
      { title: 'Cascade Last-Mile Van Telematics', accIdx: 3, stage: 'Won', priority: 'High', source: 'Website', value: 90000000, daysAgo: 2, expectedOffset: -2, actualOffset: -2, contactIdxs: [5, 6] },
      { title: 'BlueLine Cold-Chain Sensor Suite', accIdx: 2, stage: 'Won', priority: 'High', source: 'Outbound', value: 125000000, daysAgo: 35, expectedOffset: -35, actualOffset: -35, contactIdxs: [3, 4] },
      { title: 'Delta Heavy Haul ELD Compliance', accIdx: 4, stage: 'Won', priority: 'Medium', source: 'Partner', value: 150000000, daysAgo: 68, expectedOffset: -68, actualOffset: -68, contactIdxs: [7, 8] },
      { title: 'NorthStar Beverage Route Optimization', accIdx: 10, stage: 'Won', priority: 'Medium', source: 'Website', value: 72000000, daysAgo: 102, expectedOffset: -102, actualOffset: -102, contactIdxs: [18, 19] },
      { title: 'Summit HVAC 35-Van Starter Pack', accIdx: 11, stage: 'Won', priority: 'Low', source: 'LinkedIn', value: 36000000, daysAgo: 138, expectedOffset: -138, actualOffset: -138, contactIdxs: [20, 21] },
      { title: 'Harbor Drayage Port Yard Tracking', accIdx: 7, stage: 'Won', priority: 'Medium', source: 'Trade Show', value: 84000000, daysAgo: 164, expectedOffset: -164, actualOffset: -164, contactIdxs: [13, 14] },

      // Proposal (5 deals)
      { title: 'Evergreen Municipal Fleet Expansion', accIdx: 5, stage: 'Proposal', priority: 'High', source: 'Outbound', value: 110000000, daysAgo: 22, expectedOffset: 10, actualOffset: null, contactIdxs: [9, 10] },
      { title: 'Frontier Oilfield Remote GPS Grid', accIdx: 6, stage: 'Proposal', priority: 'High', source: 'Referral', value: 85000000, daysAgo: 18, expectedOffset: 14, actualOffset: null, contactIdxs: [11, 24] },
      { title: 'Metro Transit Bus Telemetry Pilot', accIdx: 9, stage: 'Proposal', priority: 'High', source: 'Partner', value: 96000000, daysAgo: 29, expectedOffset: 21, actualOffset: null, contactIdxs: [16, 17] },
      { title: 'Apex Midwest Depot Add-on', accIdx: 1, stage: 'Proposal', priority: 'Medium', source: 'Referral', value: 42000000, daysAgo: 12, expectedOffset: 7, actualOffset: null, contactIdxs: [2] },
      { title: 'Harbor Pacific Chassis Tracking', accIdx: 8, stage: 'Proposal', priority: 'Medium', source: 'Website', value: 35000000, daysAgo: 15, expectedOffset: 18, actualOffset: null, contactIdxs: [15] },

      // Qualified (5 deals)
      { title: 'BlueLine Reefer Temp Alerts Expansion', accIdx: 2, stage: 'Qualified', priority: 'High', source: 'Referral', value: 54000000, daysAgo: 9, expectedOffset: 25, actualOffset: null, contactIdxs: [3, 23] },
      { title: 'Frontier Safety Dashcam Bundle', accIdx: 6, stage: 'Qualified', priority: 'Medium', source: 'LinkedIn', value: 48000000, daysAgo: 11, expectedOffset: 30, actualOffset: null, contactIdxs: [12] },
      { title: 'Cascade Holiday Surge Fleet Licenses', accIdx: 3, stage: 'Qualified', priority: 'Medium', source: 'Website', value: 27500000, daysAgo: 8, expectedOffset: 20, actualOffset: null, contactIdxs: [5] },
      { title: 'NorthStar Cold Delivery Add-on', accIdx: 10, stage: 'Qualified', priority: 'Low', source: 'Outbound', value: 22000000, daysAgo: 14, expectedOffset: 35, actualOffset: null, contactIdxs: [25] },
      { title: 'Delta Crane Asset Beacons', accIdx: 4, stage: 'Qualified', priority: 'Medium', source: 'Trade Show', value: 39000000, daysAgo: 19, expectedOffset: 28, actualOffset: null, contactIdxs: [8] },

      // New (4 deals)
      { title: 'Metro Paratransit Fleet Sync', accIdx: 9, stage: 'New', priority: 'Medium', source: 'Website', value: 30000000, daysAgo: 3, expectedOffset: 42, actualOffset: null, contactIdxs: [16] },
      { title: 'Summit Service AI Routing Upgrade', accIdx: 11, stage: 'New', priority: 'Low', source: 'Website', value: 15000000, daysAgo: 5, expectedOffset: 45, actualOffset: null, contactIdxs: [20] },
      { title: 'Evergreen Recycling Route Telemetry', accIdx: 5, stage: 'New', priority: 'High', source: 'LinkedIn', value: 60000000, daysAgo: 2, expectedOffset: 40, actualOffset: null, contactIdxs: [9] },
      { title: 'Apex Security Compliance Module', accIdx: 0, stage: 'New', priority: 'Medium', source: 'Referral', value: 24000000, daysAgo: 6, expectedOffset: 38, actualOffset: null, contactIdxs: [22] },

      // Lost (4 deals)
      { title: 'Harbor Legacy Hardware Retrofit', accIdx: 7, stage: 'Lost', priority: 'Low', source: 'Outbound', value: 65000000, daysAgo: 55, expectedOffset: -45, actualOffset: -42, contactIdxs: [13] },
      { title: 'Delta Subcontractor Portal License', accIdx: 4, stage: 'Lost', priority: 'Medium', source: 'Website', value: 45000000, daysAgo: 85, expectedOffset: -70, actualOffset: -68, contactIdxs: [7] },
      { title: 'NorthStar Legacy GPS Migration', accIdx: 10, stage: 'Lost', priority: 'Low', source: 'Partner', value: 25000000, daysAgo: 120, expectedOffset: -105, actualOffset: -100, contactIdxs: [18] },
      { title: 'Summit Dispatch SMS Pack', accIdx: 11, stage: 'Lost', priority: 'Low', source: 'LinkedIn', value: 5000000, daysAgo: 150, expectedOffset: -135, actualOffset: -132, contactIdxs: [21] },
    ];

    const stageOrders = { New: 0, Qualified: 0, Proposal: 0, Won: 0, Lost: 0 };
    const dealIds = [];

    for (const d of dealSpecs) {
      const order = stageOrders[d.stage]++;
      const createdAt = daysFromNow(-d.daysAgo);
      const expectedDate = d.expectedOffset !== null ? isoDate(daysFromNow(d.expectedOffset)) : null;
      const actualDate = d.actualOffset !== null ? isoDate(daysFromNow(d.actualOffset)) : null;

      const res = await client.query(
        `INSERT INTO deals (
          owner_id, account_id, title, stage, priority, source, value_paise,
          board_order, expected_close_date, actual_close_date, notes, created_at, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)
         RETURNING id`,
        [
          ownerId,
          accountIds[d.accIdx],
          d.title,
          d.stage,
          d.priority,
          d.source,
          d.value,
          order,
          expectedDate,
          actualDate,
          `FleetPulse SaaS opportunity for ${accountSpecs[d.accIdx].name}.`,
          createdAt,
        ]
      );
      const dealId = res.rows[0].id;
      dealIds.push(dealId);

      // Link deal_contacts
      for (let i = 0; i < d.contactIdxs.length; i++) {
        await client.query(
          `INSERT INTO deal_contacts (deal_id, contact_id, role)
           VALUES ($1, $2, $3)`,
          [dealId, contactIds[d.contactIdxs[i]], i === 0 ? 'Economic Buyer' : 'Champion']
        );
      }

      // Log stage_transitions
      await client.query(
        `INSERT INTO stage_transitions (owner_id, deal_id, from_stage, to_stage, changed_at)
         VALUES ($1, $2, NULL, 'New', $3)`,
        [ownerId, dealId, createdAt]
      );
      if (d.stage !== 'New') {
        await client.query(
          `INSERT INTO stage_transitions (owner_id, deal_id, from_stage, to_stage, changed_at)
           VALUES ($1, $2, 'New', $3, $4)`,
          [ownerId, dealId, d.stage, daysFromNow(-Math.max(1, d.daysAgo - 2))]
        );
      }
    }

    // 4. Insert 40 Leads (spread across 6 months & all 5 statuses, mix of converted & unconverted)
    const leadSources = ['Website', 'Referral', 'Outbound', 'LinkedIn', 'Partner', 'Trade Show'];
    const leadStatuses = ['New', 'Qualified', 'Proposal', 'Won', 'Lost'];
    const leadPriorities = ['Low', 'Medium', 'High'];
    const leadCompanies = [
      'Atlas Trucking Co', 'Beacon Courier', 'Crestline Logistics', 'Dune Transport',
      'Eagle Eye Freight', 'Falcon Express', 'Granite Hauling', 'Horizon Transit',
      'Ironclad Fleet', 'Jetstream Parcel', 'Keystone Moving', 'Liberty Tankers',
      'Monarch Carriers', 'Nautilus Cold Storage', 'Orion Shuttle', 'Pioneer Towing',
      'Quantum Drayage', 'Redwood Timber Haul', 'Silverline Coaches', 'Titan Excavating',
      'United Field Tech', 'Vanguard Armored', 'Westcoast Produce', 'Xpress Pharma Logistics',
      'Yellowstone Tours', 'Zenith Utility Fleet', 'Alpha Regional Rail', 'Bravo Cargo',
      'Canyon Aggregate', 'Dakota Grain Haul', 'Emerald Marine Cartage', 'Foxtrot Medical',
      'Glacier Ice Delivery', 'Highland Construction', 'Indigo Fleet Rentals', 'Juniper Landscaping',
      'Kestrel Air Cargo', 'Lumen Fiber Vans', 'Meridian Port Ops', 'Noble Auto Transport',
    ];
    const leadFirstNames = [
      'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Avery', 'Quinn', 'Parker',
      'Reese', 'Drew', 'Cameron', 'Skyler', 'Logan', 'Kendall', 'Peyton', 'Harper',
      'Rowan', 'Sage', 'Finley', 'Emerson', 'Dakota', 'Charlie', 'Hayden', 'Remy',
      'Elliot', 'Sawyer', 'Micah', 'Toby', 'Ashton', 'Jesse', 'Nolan', 'Kieran',
      'Adriana', 'Bianca', 'Mateo', 'Soren', 'Kira', 'Milo', 'Clara', 'Oscar',
    ];
    const leadLastNames = [
      'Hayes', 'Keller', 'Bates', 'Dunn', 'Fletcher', 'Gardner', 'Howell', 'Jennings',
      'Kerr', 'Lambert', 'Manning', 'Newton', 'Osborne', 'Pratt', 'Ramsey', 'Sutton',
      'Thornton', 'Vaughn', 'Walsh', 'Zimmerman', 'Barrett', 'Cross', 'Dalton', 'Ellis',
      'Franklin', 'Gibson', 'Holmes', 'Ingram', 'Jacobs', 'Knox', 'Lawson', 'Marsh',
      'Norris', 'Owens', 'pearson', 'Quinn', 'Rhodes', 'Steele', 'Tanner', 'Upton',
    ];

    const leadIds = [];
    for (let i = 0; i < 40; i++) {
      const fullName = `${leadFirstNames[i]} ${leadLastNames[i].charAt(0).toUpperCase() + leadLastNames[i].slice(1)}`;
      const company = leadCompanies[i];
      const slug = company.toLowerCase().replace(/[^a-z0-9]/g, '');
      const email = `${leadFirstNames[i].toLowerCase()}.${leadLastNames[i].toLowerCase()}@${slug}.com`;
      const status = leadStatuses[i % leadStatuses.length];
      const priority = leadPriorities[i % leadPriorities.length];
      const source = leadSources[i % leadSources.length];
      const valuePaise = (10 + (i % 41)) * 500000; // multiples of ₹5,000/mo (₹50,000 to ₹2,50,000)
      const daysAgo = Math.floor((i * 175) / 40) + 1;
      const createdAt = daysFromNow(-daysAgo);
      const updatedAt = daysFromNow(-Math.max(0, daysAgo - 1));

      // First 8 leads are converted (linking to seeded accounts, contacts, deals)
      const isConverted = i < 8;
      const convertedAccountId = isConverted ? accountIds[i % accountIds.length] : null;
      const convertedContactId = isConverted ? contactIds[i % contactIds.length] : null;
      const convertedDealId = isConverted ? dealIds[i % dealIds.length] : null;
      const convertedAt = isConverted ? daysFromNow(-Math.max(1, daysAgo - 1)) : null;

      const bant = {
        budget: i % 2 === 0 ? '₹50,000 - ₹2,50,000/mo approved' : 'Evaluating Q2 fleet budget',
        authority: i % 3 === 0 ? 'VP Operations' : 'Fleet Director',
        need: 'Real-time GPS tracking, ELD compliance & idle reduction',
        timeline: i % 2 === 0 ? '30 days' : '60-90 days',
      };

      const res = await client.query(
        `INSERT INTO leads (
          owner_id, name, email, phone, company, source, status, priority, value_paise,
          bant_notes, mql_at, sql_at, notes, is_converted, converted_at,
          converted_account_id, converted_contact_id, converted_deal_id, created_at, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
         RETURNING id`,
        [
          ownerId,
          fullName,
          email,
          `+1-555-02${String(i).padStart(2, '0')}`,
          company,
          source,
          status,
          priority,
          valuePaise,
          JSON.stringify(bant),
          createdAt,
          status !== 'New' ? updatedAt : null,
          `Inbound fleet inquiry from ${company} (${10 + (i % 45)} vehicles).`,
          isConverted,
          convertedAt,
          convertedAccountId,
          convertedContactId,
          convertedDealId,
          createdAt,
          updatedAt,
        ]
      );
      leadIds.push(res.rows[0].id);
    }

    // 5. Insert 6 Projects (linked to Accounts & Won Deals)
    const projectSpecs = [
      { accIdx: 0, dealIdx: 0, name: 'Apex Freight 120-Truck Onboarding', status: 'Active', budget: 45, startOffset: -3, endOffset: 27 },
      { accIdx: 3, dealIdx: 1, name: 'Cascade Last-Mile Fleet Rollout', status: 'Planning', budget: 20, startOffset: -1, endOffset: 29 },
      { accIdx: 2, dealIdx: 2, name: 'BlueLine Cold-Chain Sensor Integration', status: 'Active', budget: 36, startOffset: -28, endOffset: 14 },
      { accIdx: 4, dealIdx: 3, name: 'Delta Heavy Haul ELD Deployment', status: 'Completed', budget: 40, startOffset: -60, endOffset: -10 },
      { accIdx: 10, dealIdx: 4, name: 'NorthStar Route Sync Implementation', status: 'On Hold', budget: 24, startOffset: -45, endOffset: 15 },
      { accIdx: 11, dealIdx: 5, name: 'Summit HVAC Starter Onboarding', status: 'Completed', budget: 16, startOffset: -120, endOffset: -85 },
    ];

    const projectIds = [];
    for (const p of projectSpecs) {
      const res = await client.query(
        `INSERT INTO projects (owner_id, account_id, deal_id, name, description, status, budget_hours, start_date, target_end_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          ownerId,
          accountIds[p.accIdx],
          dealIds[p.dealIdx],
          p.name,
          `Post-sale onboarding & GPS hardware provisioning for ${accountSpecs[p.accIdx].name}.`,
          p.status,
          p.budget,
          isoDate(daysFromNow(p.startOffset)),
          isoDate(daysFromNow(p.endOffset)),
        ]
      );
      projectIds.push(res.rows[0].id);
    }

    // 6. Insert 22 Notes (pinned + linked + unlinked)
    const noteSpecs = [
      { content: 'Apex Freight CFO confirmed annual prepay discount is approved pending SOC2 report.', pinned: true, leadIdx: null, contactIdx: 0, dealIdx: 0 },
      { content: 'BlueLine needs temperature probe thresholds configured below 36°F with SMS escalation.', pinned: true, leadIdx: null, contactIdx: 3, dealIdx: 2 },
      { content: 'Evergreen Waste RFP deadline moved up by 5 business days; send revised SLA addendum.', pinned: true, leadIdx: null, contactIdx: 9, dealIdx: 7 },
      { content: 'Q4 pipeline target: prioritize 50+ vehicle fleets with ELD compliance pain points.', pinned: true, leadIdx: null, contactIdx: null, dealIdx: null },
      { content: 'Cascade Last-Mile team uses Samsara today; highlight our zero-contract-lockup migration.', pinned: false, leadIdx: null, contactIdx: 5, dealIdx: 1 },
      { content: 'Frontier Oilfield operates in low-cellular zones in West Texas: demo satellite fallback.', pinned: false, leadIdx: null, contactIdx: 11, dealIdx: 8 },
      { content: 'Metro Transit procurement requires municipal vendor form W-9 and insurance cert.', pinned: false, leadIdx: null, contactIdx: 16, dealIdx: 9 },
      { content: 'Atlas Trucking lead wants 14-day pilot on 5 long-haul tractors.', pinned: false, leadIdx: 8, contactIdx: null, dealIdx: null },
      { content: 'Beacon Courier asked about webhook integration with their dispatch ERP.', pinned: false, leadIdx: 9, contactIdx: null, dealIdx: null },
      { content: 'Crestline Logistics fleet renewal with incumbent expires next month.', pinned: false, leadIdx: 10, contactIdx: null, dealIdx: null },
      { content: 'Delta Heavy Haul kickoff went smoothly; driver app adoption at 94%.', pinned: false, leadIdx: null, contactIdx: 7, dealIdx: 3 },
      { content: 'Follow up with Harbor Drayage on Pacific terminal expansion timeline.', pinned: false, leadIdx: null, contactIdx: 13, dealIdx: 11 },
      { content: 'NorthStar Beverage wants fuel-card integration scoped for rollout.', pinned: false, leadIdx: null, contactIdx: 18, dealIdx: 4 },
      { content: 'Summit HVAC referral bonus eligible after 90 days active subscription.', pinned: false, leadIdx: null, contactIdx: 20, dealIdx: 5 },
      { content: 'Dune Transport lead requested pricing breakdown for 30 dump trucks.', pinned: false, leadIdx: 11, contactIdx: null, dealIdx: null },
      { content: 'Eagle Eye Freight prefers Tuesday morning check-ins.', pinned: false, leadIdx: 12, contactIdx: null, dealIdx: null },
      { content: 'Reminder: update standard onboarding checklist with new OBD-II dongle firmware steps.', pinned: false, leadIdx: null, contactIdx: null, dealIdx: null },
      { content: 'Compare Q3 vs Q4 conversion velocity across Trade Show leads.', pinned: false, leadIdx: null, contactIdx: null, dealIdx: null },
      { content: 'Priya Nair (Apex Security) approved SSO SAML metadata exchange.', pinned: false, leadIdx: null, contactIdx: 22, dealIdx: 20 },
      { content: 'Falcon Express lead is evaluating 3 telematics vendors; send ROI calculator.', pinned: false, leadIdx: 13, contactIdx: null, dealIdx: null },
      { content: 'Granite Hauling needs ruggedized IP67 trackers for quarry equipment.', pinned: false, leadIdx: 14, contactIdx: null, dealIdx: null },
      { content: 'Horizon Transit requested multi-depot role permissions roadmap.', pinned: false, leadIdx: 15, contactIdx: null, dealIdx: null },
    ];

    for (const n of noteSpecs) {
      await client.query(
        `INSERT INTO notes (owner_id, content, pinned, lead_id, contact_id, deal_id)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          ownerId,
          n.content,
          n.pinned,
          n.leadIdx !== null ? leadIds[n.leadIdx] : null,
          n.contactIdx !== null ? contactIds[n.contactIdx] : null,
          n.dealIdx !== null ? dealIds[n.dealIdx] : null,
        ]
      );
    }

    // 7. Insert 28 Tasks (overdue, due today, upcoming, completed, milestones)
    const taskSpecs = [
      // Overdue (5 tasks)
      { title: 'Send revised SLA to Evergreen Waste', status: 'Pending', priority: 'High', startOffset: -6, dueOffset: -3, dealIdx: 7, contactIdx: 9, leadIdx: null, projIdx: null, milestone: false },
      { title: 'Follow up with Frontier Oilfield on security questionnaire', status: 'In Progress', priority: 'High', startOffset: -5, dueOffset: -2, dealIdx: 8, contactIdx: 11, leadIdx: null, projIdx: null, milestone: false },
      { title: 'Call Atlas Trucking about pilot kit shipping', status: 'Pending', priority: 'Medium', startOffset: -4, dueOffset: -1, dealIdx: null, contactIdx: null, leadIdx: 8, projIdx: null, milestone: false },
      { title: 'Confirm Metro Transit vendor registration', status: 'Pending', priority: 'High', startOffset: -8, dueOffset: -4, dealIdx: 9, contactIdx: 16, leadIdx: null, projIdx: null, milestone: false },
      { title: 'Verify Apex Midwest depot vehicle VIN list', status: 'In Progress', priority: 'Medium', startOffset: -3, dueOffset: -1, dealIdx: 10, contactIdx: 2, leadIdx: null, projIdx: null, milestone: false },

      // Due Today (4 tasks)
      { title: 'Deliver Cascade Last-Mile kickoff deck', status: 'In Progress', priority: 'High', startOffset: -1, dueOffset: 0, dealIdx: 1, contactIdx: 5, leadIdx: null, projIdx: 1, milestone: true },
      { title: 'Review BlueLine cold-chain threshold alerts', status: 'Pending', priority: 'High', startOffset: 0, dueOffset: 0, dealIdx: 2, contactIdx: 3, leadIdx: null, projIdx: 2, milestone: false },
      { title: 'Send Beacon Courier webhook API docs', status: 'Pending', priority: 'Medium', startOffset: 0, dueOffset: 0, dealIdx: null, contactIdx: null, leadIdx: 9, projIdx: null, milestone: false },
      { title: 'Prepare Harbor Pacific pricing proposal', status: 'Pending', priority: 'Medium', startOffset: -1, dueOffset: 0, dealIdx: 11, contactIdx: 15, leadIdx: null, projIdx: null, milestone: false },

      // Upcoming (11 tasks including project milestones)
      { title: 'Apex Freight Kickoff & Hardware Ship', status: 'In Progress', priority: 'High', startOffset: 0, dueOffset: 3, dealIdx: 0, contactIdx: 0, leadIdx: null, projIdx: 0, milestone: true },
      { title: 'Apex Freight Telematics Training', status: 'Pending', priority: 'High', startOffset: 4, dueOffset: 14, dealIdx: 0, contactIdx: 0, leadIdx: null, projIdx: 0, milestone: true },
      { title: 'Apex Freight Go-Live Sign-Off', status: 'Pending', priority: 'High', startOffset: 15, dueOffset: 28, dealIdx: 0, contactIdx: 1, leadIdx: null, projIdx: 0, milestone: true },
      { title: 'Cascade Van GPS Provisioning', status: 'Pending', priority: 'Medium', startOffset: 3, dueOffset: 13, dealIdx: 1, contactIdx: 5, leadIdx: null, projIdx: 1, milestone: true },
      { title: 'Cascade Go-Live Audit', status: 'Pending', priority: 'Medium', startOffset: 14, dueOffset: 27, dealIdx: 1, contactIdx: 6, leadIdx: null, projIdx: 1, milestone: true },
      { title: 'BlueLine Probe Calibration Check', status: 'Pending', priority: 'High', startOffset: 2, dueOffset: 8, dealIdx: 2, contactIdx: 4, leadIdx: null, projIdx: 2, milestone: true },
      { title: 'Schedule Crestline Logistics discovery call', status: 'Pending', priority: 'Medium', startOffset: 1, dueOffset: 4, dealIdx: null, contactIdx: null, leadIdx: 10, projIdx: null, milestone: false },
      { title: 'Draft ROI sheet for Falcon Express', status: 'Pending', priority: 'Medium', startOffset: 2, dueOffset: 5, dealIdx: null, contactIdx: null, leadIdx: 13, projIdx: null, milestone: false },
      { title: 'Quarterly business review with NorthStar', status: 'Pending', priority: 'Low', startOffset: 5, dueOffset: 12, dealIdx: 4, contactIdx: 18, leadIdx: null, projIdx: 4, milestone: false },
      { title: 'Check in with Delta asset beacons team', status: 'Pending', priority: 'Medium', startOffset: 3, dueOffset: 9, dealIdx: 16, contactIdx: 8, leadIdx: null, projIdx: null, milestone: false },
      { title: 'Demo satellite tracking for Frontier HSE', status: 'Pending', priority: 'High', startOffset: 2, dueOffset: 6, dealIdx: 13, contactIdx: 12, leadIdx: null, projIdx: null, milestone: false },

      // Completed (8 tasks)
      { title: 'Sign MSA with Apex Freight Systems', status: 'Completed', priority: 'High', startOffset: -10, dueOffset: -5, dealIdx: 0, contactIdx: 0, leadIdx: null, projIdx: null, milestone: false },
      { title: 'Complete Delta ELD driver training', status: 'Completed', priority: 'High', startOffset: -30, dueOffset: -15, dealIdx: 3, contactIdx: 7, leadIdx: null, projIdx: 3, milestone: true },
      { title: 'Delta Heavy Haul Go-Live Sign-Off', status: 'Completed', priority: 'High', startOffset: -15, dueOffset: -10, dealIdx: 3, contactIdx: 8, leadIdx: null, projIdx: 3, milestone: true },
      { title: 'Provision BlueLine account credentials', status: 'Completed', priority: 'Medium', startOffset: -28, dueOffset: -22, dealIdx: 2, contactIdx: 4, leadIdx: null, projIdx: 2, milestone: true },
      { title: 'Send Summit HVAC welcome kit', status: 'Completed', priority: 'Low', startOffset: -115, dueOffset: -105, dealIdx: 5, contactIdx: 20, leadIdx: null, projIdx: 5, milestone: true },
      { title: 'Qualify Dune Transport BANT criteria', status: 'Completed', priority: 'Medium', startOffset: -12, dueOffset: -9, dealIdx: null, contactIdx: null, leadIdx: 11, projIdx: null, milestone: false },
      { title: 'Run fleet sizing audit for Evergreen', status: 'Completed', priority: 'High', startOffset: -14, dueOffset: -8, dealIdx: 7, contactIdx: 9, leadIdx: null, projIdx: null, milestone: false },
      { title: 'Upload Cascade insurance certificate', status: 'Completed', priority: 'Medium', startOffset: -6, dueOffset: -3, dealIdx: 1, contactIdx: 6, leadIdx: null, projIdx: null, milestone: false },
    ];

    const taskIds = [];
    for (const t of taskSpecs) {
      const dueDate = daysFromNow(t.dueOffset);
      const startDate = isoDate(daysFromNow(t.startOffset));
      const completedAt = t.status === 'Completed' ? daysFromNow(t.dueOffset) : null;
      const res = await client.query(
        `INSERT INTO tasks (
          owner_id, title, description, start_date, due_date, status, priority,
          related_lead_id, related_contact_id, related_deal_id, project_id, is_milestone, completed_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id`,
        [
          ownerId,
          t.title,
          `Follow-up action item: ${t.title}.`,
          startDate,
          dueDate,
          t.status,
          t.priority,
          t.leadIdx !== null ? leadIds[t.leadIdx] : null,
          t.contactIdx !== null ? contactIds[t.contactIdx] : null,
          t.dealIdx !== null ? dealIds[t.dealIdx] : null,
          t.projIdx !== null ? projectIds[t.projIdx] : null,
          t.milestone,
          completedAt,
        ]
      );
      taskIds.push(res.rows[0].id);
    }

    // 8. Insert 18 Time Entries (hourly rates between ₹1,500 and ₹5,000)
    const billableRatesPaise = [150000, 250000, 350000, 500000];
    for (let i = 0; i < 18; i++) {
      const projIdx = i % projectIds.length;
      const isBillable = i % 5 !== 0;
      const start = daysFromNow(-20 + i);
      start.setUTCHours(9, 0, 0, 0);
      const durationMinutes = 60 + (i % 4) * 30;
      const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
      const ratePaise = isBillable ? billableRatesPaise[i % billableRatesPaise.length] : 0;

      await client.query(
        `INSERT INTO time_entries (
          owner_id, project_id, task_id, description, started_at, ended_at,
          duration_minutes, is_billable, hourly_rate_paise_snapshot
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          ownerId,
          projectIds[projIdx],
          taskIds[i % taskIds.length],
          `Implementation work session #${i + 1} (${projectSpecs[projIdx].name})`,
          start,
          end,
          durationMinutes,
          isBillable,
          ratePaise,
        ]
      );
    }
  });

  console.log('[seed] Demo dataset seeded successfully for alex@fleetpulse.io.');
};

seed()
  .catch((err) => {
    console.error('[seed] Seeding failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
