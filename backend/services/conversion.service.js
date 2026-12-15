import { withTransaction } from '../config/db.js';
import { ApiError } from '../utils/apiError.js';

/**
 * Atomically converts a Lead into Account + Contact + Qualified Deal inside
 * a single PostgreSQL transaction (BEGIN / COMMIT / ROLLBACK) with FOR UPDATE locking.
 * Preserves leads.status on conversion and tracks conversion state via is_converted.
 */
export const convertLead = async (ownerId, leadId) => {
  return withTransaction(async (client) => {
    const leadRes = await client.query(
      'SELECT * FROM leads WHERE id = $1 AND owner_id = $2 FOR UPDATE',
      [leadId, ownerId]
    );

    if (leadRes.rows.length === 0) {
      throw new ApiError(404, 'Lead not found.');
    }

    const lead = leadRes.rows[0];
    if (lead.is_converted) {
      throw new ApiError(409, 'Lead has already been converted.');
    }

    // 1. Find existing Account by (owner_id, LOWER(name)) or create one.
    let account;
    const accRes = await client.query(
      'SELECT * FROM accounts WHERE owner_id = $1 AND LOWER(name) = LOWER($2)',
      [ownerId, lead.company.trim()]
    );
    if (accRes.rows.length > 0) {
      account = accRes.rows[0];
    } else {
      const emailDomain = lead.email.includes('@') ? lead.email.split('@')[1].toLowerCase() : null;
      const insertedAcc = await client.query(
        `INSERT INTO accounts (owner_id, name, domain)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [ownerId, lead.company.trim(), emailDomain]
      );
      account = insertedAcc.rows[0];
    }

    // 2. Find existing Contact by (owner_id, LOWER(email)) or create one linked to Account.
    const normalizedEmail = lead.email.trim().toLowerCase();
    let contact;
    const contactRes = await client.query(
      'SELECT * FROM contacts WHERE owner_id = $1 AND LOWER(email) = LOWER($2)',
      [ownerId, normalizedEmail]
    );
    if (contactRes.rows.length > 0) {
      contact = contactRes.rows[0];
      if (!contact.account_id) {
        const updatedContact = await client.query(
          `UPDATE contacts SET account_id = $3, updated_at = NOW()
           WHERE id = $2 AND owner_id = $1 RETURNING *`,
          [ownerId, contact.id, account.id]
        );
        contact = updatedContact.rows[0];
      }
    } else {
      const insertedContact = await client.query(
        `INSERT INTO contacts (owner_id, account_id, name, email, phone, company, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          ownerId,
          account.id,
          lead.name.trim(),
          normalizedEmail,
          lead.phone || null,
          lead.company.trim(),
          lead.notes || null,
        ]
      );
      contact = insertedContact.rows[0];
    }

    // 3. Insert Deal in stage 'Qualified' copying value_paise, priority, source, notes.
    const orderRes = await client.query(
      `SELECT COALESCE(MAX(board_order), -1) + 1 AS next_order
       FROM deals
       WHERE owner_id = $1 AND stage = 'Qualified'`,
      [ownerId]
    );
    const boardOrder = orderRes.rows[0].next_order;

    const dealRes = await client.query(
      `INSERT INTO deals (
        owner_id, account_id, lead_id, title, stage, priority, source,
        value_paise, board_order, notes
       )
       VALUES ($1, $2, $3, $4, 'Qualified', $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        ownerId,
        account.id,
        lead.id,
        `${lead.company.trim()} - ${lead.name.trim()}`,
        lead.priority,
        lead.source,
        lead.value_paise,
        boardOrder,
        lead.notes || null,
      ]
    );
    const deal = dealRes.rows[0];

    await client.query(
      `INSERT INTO deal_contacts (deal_id, contact_id, role)
       VALUES ($1, $2, 'Primary Contact')
       ON CONFLICT (deal_id, contact_id) DO NOTHING`,
      [deal.id, contact.id]
    );

    await client.query(
      `INSERT INTO stage_transitions (owner_id, deal_id, from_stage, to_stage)
       VALUES ($1, $2, NULL, 'Qualified')`,
      [ownerId, deal.id]
    );

    // 4. Re-link existing notes and tasks tied to this lead.
    await client.query(
      `UPDATE notes
       SET deal_id = COALESCE(deal_id, $3),
           contact_id = COALESCE(contact_id, $4),
           updated_at = NOW()
       WHERE owner_id = $1 AND lead_id = $2`,
      [ownerId, lead.id, deal.id, contact.id]
    );

    await client.query(
      `UPDATE tasks
       SET related_deal_id = COALESCE(related_deal_id, $3),
           related_contact_id = COALESCE(related_contact_id, $4),
           updated_at = NOW()
       WHERE owner_id = $1 AND related_lead_id = $2`,
      [ownerId, lead.id, deal.id, contact.id]
    );

    // 5. Mark lead converted without mutating leads.status.
    const updatedLeadRes = await client.query(
      `UPDATE leads
       SET is_converted = TRUE,
           converted_at = NOW(),
           converted_account_id = $3,
           converted_contact_id = $4,
           converted_deal_id = $5,
           updated_at = NOW()
       WHERE id = $2 AND owner_id = $1
       RETURNING *`,
      [ownerId, lead.id, account.id, contact.id, deal.id]
    );

    return {
      lead: updatedLeadRes.rows[0],
      account,
      contact,
      deal,
    };
  });
};

