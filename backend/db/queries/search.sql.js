import { query } from '../../config/db.js';

export const globalSearch = async (ownerId, searchTerm) => {
  const pattern = `%${searchTerm.trim()}%`;

  const [accountsRes, contactsRes, leadsRes, dealsRes] = await Promise.all([
    query(
      `SELECT id, name, industry, domain
       FROM accounts
       WHERE owner_id = $1
         AND (name ILIKE $2 OR COALESCE(domain, '') ILIKE $2 OR COALESCE(industry, '') ILIKE $2)
       ORDER BY name ASC
       LIMIT 5`,
      [ownerId, pattern]
    ),
    query(
      `SELECT id, name, email, company, title
       FROM contacts
       WHERE owner_id = $1
         AND (name || ' ' || email || ' ' || COALESCE(company, '')) ILIKE $2
       ORDER BY favorite DESC, name ASC
       LIMIT 5`,
      [ownerId, pattern]
    ),
    query(
      `SELECT id, name, email, company, status, value_paise
       FROM leads
       WHERE owner_id = $1
         AND (name || ' ' || email || ' ' || company) ILIKE $2
       ORDER BY updated_at DESC
       LIMIT 5`,
      [ownerId, pattern]
    ),
    query(
      `SELECT d.id, d.title, d.stage, d.value_paise, a.name AS account_name
       FROM deals d
       LEFT JOIN accounts a ON a.id = d.account_id AND a.owner_id = $1
       WHERE d.owner_id = $1
         AND (d.title ILIKE $2 OR COALESCE(a.name, '') ILIKE $2)
       ORDER BY d.updated_at DESC
       LIMIT 5`,
      [ownerId, pattern]
    ),
  ]);

  return {
    accounts: accountsRes.rows,
    contacts: contactsRes.rows,
    leads: leadsRes.rows,
    deals: dealsRes.rows,
  };
};
