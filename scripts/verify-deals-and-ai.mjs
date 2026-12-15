// Local-dev verification script for lead conversion, deal pipeline reordering, IDOR isolation, and Gemini AI endpoints.
import { pool } from '../backend/config/db.js';
import { summarizeLead } from '../backend/services/ai.service.js';

const BASE = 'http://localhost:8000/api';
const TEMP_EMAIL = 'deals.idor@fleetpulse.in';

const assert = (cond, msg) => {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg);
};

const req = async (path, opts = {}) => {
  const res = await fetch(BASE + path, opts);
  const ct = res.headers.get('content-type') || '';
  const body = ct.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, body };
};

let tempUserId = null;
let tempLeadId = null;
let tempDealId = null;
let tempAccountId = null;
let tempContactId = null;

try {
  await pool.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [TEMP_EMAIL]);

  // 1. Login as demo user Alex
  const loginRes = await req('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'alex@fleetpulse.io', password: 'Test@1234' }),
  });
  assert(loginRes.status === 200 && loginRes.body.token, 'alex login');
  const alexId = loginRes.body.user.id;
  const alexHdr = { Authorization: 'Bearer ' + loginRes.body.token, 'Content-Type': 'application/json' };

  // 2. Create temporary lead -> convert atomically -> verify 409 on double convert
  const createdLead = await req('/leads', {
    method: 'POST',
    headers: alexHdr,
    body: JSON.stringify({
      name: 'Vikram Mehta',
      email: 'vikram@bharatlogistics.in',
      phone: '+91-98200-99887',
      company: 'Bharat Logistics Conversion Test',
      source: 'Website',
      status: 'New',
      priority: 'High',
      value_paise: 15000000, // ₹1,50,000
      notes: 'Evaluating 30 GPS trackers at ₹5,000/mo.',
    }),
  });
  assert(createdLead.status === 201, 'create temp lead');
  tempLeadId = createdLead.body.data.id;

  const conv1 = await req(`/leads/${tempLeadId}/convert`, {
    method: 'POST',
    headers: alexHdr,
  });
  assert(conv1.status === 201, 'first lead convert returns 201');
  assert(conv1.body.data.deal.stage === 'Qualified', 'converted deal starts in Qualified');
  assert(conv1.body.data.lead.is_converted === true, 'lead marked converted');
  assert(conv1.body.data.lead.status === 'New', 'lead status stays unchanged on conversion');
  tempDealId = conv1.body.data.deal.id;
  tempAccountId = conv1.body.data.account.id;
  tempContactId = conv1.body.data.contact.id;

  const conv2 = await req(`/leads/${tempLeadId}/convert`, {
    method: 'POST',
    headers: alexHdr,
  });
  assert(conv2.status === 409, 'double convert returns 409');

  // 3. Verify PATCH /api/deals/reorder precedence & stage_transitions logging
  const reorderRes = await req('/deals/reorder', {
    method: 'PATCH',
    headers: alexHdr,
    body: JSON.stringify({
      dealId: tempDealId,
      targetStage: 'Proposal',
      orderedIds: [tempDealId],
    }),
  });
  assert(reorderRes.status === 200 && reorderRes.body.data.stage === 'Proposal', 'deal reorder to Proposal');

  const dealDetail = await req(`/deals/${tempDealId}`, { headers: alexHdr });
  assert(dealDetail.status === 200, 'get deal detail');
  assert(
    dealDetail.body.data.stage_transitions.some((t) => t.to_stage === 'Proposal'),
    'stage_transitions logged Proposal move'
  );

  // 4. Verify 2-user IDOR on deals & deal_contacts
  const reg2 = await req('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Deals IDOR', email: TEMP_EMAIL, password: 'Password123' }),
  });
  assert(reg2.status === 201, 'register user 2');
  tempUserId = reg2.body.user.id;
  const u2Hdr = { Authorization: 'Bearer ' + reg2.body.token, 'Content-Type': 'application/json' };

  const u2Contact = await req('/contacts', {
    method: 'POST',
    headers: u2Hdr,
    body: JSON.stringify({ name: 'U2 Contact', email: 'u2c@test.in' }),
  });
  assert(u2Contact.status === 201, 'u2 contact created');

  const idorDealGet = await req(`/deals/${tempDealId}`, { headers: u2Hdr });
  assert(idorDealGet.status === 404, 'IDOR deal GET returns 404');

  const idorLink = await req(`/deals/${tempDealId}/contacts`, {
    method: 'POST',
    headers: u2Hdr,
    body: JSON.stringify({ contact_id: u2Contact.body.data.id, role: 'Spy' }),
  });
  assert(idorLink.status === 404, 'IDOR deal_contacts link returns 404');

  const alexCrossLink = await req(`/deals/${tempDealId}/contacts`, {
    method: 'POST',
    headers: alexHdr,
    body: JSON.stringify({ contact_id: u2Contact.body.data.id, role: 'Spy' }),
  });
  assert(alexCrossLink.status === 404, 'Cross-user deal_contacts link returns 404');

  // 5. Verify AI status & Gemini endpoints (or 503 if not configured)
  const aiStat = await req('/ai/status', { headers: alexHdr });
  assert(aiStat.status === 200 && typeof aiStat.body.configured === 'boolean', 'ai status endpoint');
  console.log('AI Status:', aiStat.body);

  if (aiStat.body.configured) {
    const leadSum = await req('/ai/lead-summary', {
      method: 'POST',
      headers: alexHdr,
      body: JSON.stringify({ leadId: tempLeadId }),
    });
    console.log('Lead Summary HTTP:', leadSum.status);
    assert(leadSum.status === 200 || leadSum.status === 503, 'lead-summary returns 200 or 503');
    if (leadSum.status === 200) {
      assert(!leadSum.body.data.summary.includes('\u2014'), 'no em dash in lead summary');
      assert(leadSum.body.record.ai_summary === leadSum.body.data.summary, 'ai_summary cached in DB');
    }

    const dealSum = await req('/ai/deal-summary', {
      method: 'POST',
      headers: alexHdr,
      body: JSON.stringify({ dealId: tempDealId }),
    });
    console.log('Deal Summary HTTP:', dealSum.status);
    assert(dealSum.status === 200 || dealSum.status === 503, 'deal-summary returns 200 or 503');
    if (dealSum.status === 200) {
      assert(!dealSum.body.data.nextBestAction.includes('\u2014'), 'no em dash in deal next action');
      assert(dealSum.body.record.ai_next_action === dealSum.body.data.nextBestAction, 'ai_next_action cached in DB');
    }

    const emailGen = await req('/ai/generate-email', {
      method: 'POST',
      headers: alexHdr,
      body: JSON.stringify({ dealId: tempDealId, purpose: 'Send Pricing Proposal', tone: 'Professional' }),
    });
    console.log('Generate Email HTTP:', emailGen.status);
    assert(emailGen.status === 200 || emailGen.status === 503, 'generate-email returns 200 or 503');
    if (emailGen.status === 200) {
      assert(!emailGen.body.data.body.includes('\u2014'), 'no em dash in email body');
      assert(!emailGen.body.data.body.includes('$'), 'no dollar sign in email body');
    }
  }

  // 6. Verify invalid GEMINI_MODEL returns 503
  const originalModel = process.env.GEMINI_MODEL;
  process.env.GEMINI_MODEL = 'gemini-invalid-model-xyz';
  let caught503 = false;
  try {
    await summarizeLead(alexId, tempLeadId);
  } catch (err) {
    caught503 = err.statusCode === 503;
  } finally {
    if (originalModel !== undefined) process.env.GEMINI_MODEL = originalModel;
    else delete process.env.GEMINI_MODEL;
  }
  assert(caught503, 'invalid GEMINI_MODEL throws 503');

  console.log('ALL DEALS, CONVERSION, REORDER, IDOR, AND GEMINI 503 TESTS PASSED!');
} finally {
  if (tempDealId) await pool.query('DELETE FROM deals WHERE id = $1', [tempDealId]);
  if (tempContactId) await pool.query('DELETE FROM contacts WHERE id = $1', [tempContactId]);
  if (tempAccountId) await pool.query('DELETE FROM accounts WHERE id = $1', [tempAccountId]);
  if (tempLeadId) await pool.query('DELETE FROM leads WHERE id = $1', [tempLeadId]);
  if (tempUserId) await pool.query('DELETE FROM users WHERE id = $1', [tempUserId]);
  await pool.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [TEMP_EMAIL]);
  await pool.end();
}
