// Local-dev verification script for notes, tasks, projects, Deal-Won onboarding, and time tracking.
import { pool } from '../backend/config/db.js';

const BASE = 'http://localhost:8000/api';
const TEMP_EMAIL = 'work.idor@fleetpulse.in';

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
let tempAccountId = null;
let tempDealId = null;
let tempNoteId = null;
let tempTaskId = null;
let tempTimeEntryId = null;

try {
  await pool.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [TEMP_EMAIL]);

  const loginRes = await req('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'alex@fleetpulse.io', password: 'Test@1234' }),
  });
  assert(loginRes.status === 200 && loginRes.body.token, 'alex login');
  const alexId = loginRes.body.user.id;
  const alexHdr = { Authorization: 'Bearer ' + loginRes.body.token, 'Content-Type': 'application/json' };

  // 1. Verify live AI configuration and lead summary
  const aiStat = await req('/ai/status', { headers: alexHdr });
  assert(aiStat.status === 200 && aiStat.body.configured === true, 'ai status configured');
  console.log('AI Status:', aiStat.body);

  const leadsList = await req('/leads?limit=1', { headers: alexHdr });
  const alexLeadId = leadsList.body.data[0].id;
  const contactsList = await req('/contacts?limit=1', { headers: alexHdr });
  const alexContactId = contactsList.body.data[0].id;

  const leadSum = await req('/ai/lead-summary', {
    method: 'POST',
    headers: alexHdr,
    body: JSON.stringify({ leadId: alexLeadId }),
  });
  console.log('Lead Summary HTTP:', leadSum.status);
  assert(leadSum.status === 200 || leadSum.status === 503, 'lead-summary returns 200 or rate-limit 503');
  if (leadSum.status === 200) {
    assert(leadSum.body.data.summary && !leadSum.body.data.summary.includes('\u2014'), 'no em dash in lead summary');
  }

  // 2. Create temp Account + Deal, move Deal to Won -> auto-spawn Onboarding Project + 3 milestones once
  const accRes = await req('/accounts', {
    method: 'POST',
    headers: alexHdr,
    body: JSON.stringify({ name: 'Work Temp Fleet Co' }),
  });
  assert(accRes.status === 201, 'create temp account');
  tempAccountId = accRes.body.data.id;

  const dealRes = await req('/deals', {
    method: 'POST',
    headers: alexHdr,
    body: JSON.stringify({
      title: 'Onboarding Won Hook Test Deal',
      account_id: tempAccountId,
      stage: 'New',
      priority: 'High',
      value_paise: 50000000,
    }),
  });
  assert(dealRes.status === 201, 'create temp deal');
  tempDealId = dealRes.body.data.id;

  // Move to Won via reorder
  const wonMove = await req('/deals/reorder', {
    method: 'PATCH',
    headers: alexHdr,
    body: JSON.stringify({
      dealId: tempDealId,
      targetStage: 'Won',
      orderedIds: [tempDealId],
    }),
  });
  assert(wonMove.status === 200 && wonMove.body.data.stage === 'Won', 'reorder deal to Won');

  const projRows = await pool.query(
    'SELECT * FROM projects WHERE deal_id = $1 AND owner_id = $2',
    [tempDealId, alexId]
  );
  assert(projRows.rows.length === 1, 'exactly 1 onboarding project spawned');
  const spawnedProject = projRows.rows[0];
  assert(spawnedProject.status === 'Planning', 'spawned project status is Planning');
  assert(Number(spawnedProject.budget_hours) === 20, 'spawned project budget_hours is 20');
  const startMs = new Date(spawnedProject.start_date).getTime();
  const endMs = new Date(spawnedProject.target_end_date).getTime();
  assert(Math.round((endMs - startMs) / 86400000) === 30, 'spawned project target_end_date is +30 days');

  const milestoneRows = await pool.query(
    'SELECT * FROM tasks WHERE project_id = $1 AND owner_id = $2 AND is_milestone = TRUE',
    [spawnedProject.id, alexId]
  );
  assert(milestoneRows.rows.length === 3, '3 milestone tasks spawned');

  // Re-move Proposal -> Won: confirm idempotency (no duplicate project)
  await req('/deals/reorder', {
    method: 'PATCH',
    headers: alexHdr,
    body: JSON.stringify({ dealId: tempDealId, targetStage: 'Proposal', orderedIds: [tempDealId] }),
  });
  await req('/deals/reorder', {
    method: 'PATCH',
    headers: alexHdr,
    body: JSON.stringify({ dealId: tempDealId, targetStage: 'Won', orderedIds: [tempDealId] }),
  });
  const projRowsAfter = await pool.query(
    'SELECT id FROM projects WHERE deal_id = $1 AND owner_id = $2',
    [tempDealId, alexId]
  );
  assert(projRowsAfter.rows.length === 1, 'onboarding project spawn is idempotent (once per deal)');

  // 3. Notes CRUD + Pin + Allowlist Sort
  const noteRes = await req('/notes', {
    method: 'POST',
    headers: alexHdr,
    body: JSON.stringify({
      content: 'Test note linked to deal',
      pinned: false,
      deal_id: tempDealId,
    }),
  });
  assert(noteRes.status === 201 && noteRes.body.data.deal_title === 'Onboarding Won Hook Test Deal', 'create linked note');
  tempNoteId = noteRes.body.data.id;

  const pinRes = await req(`/notes/${tempNoteId}/pin`, { method: 'PATCH', headers: alexHdr });
  assert(pinRes.status === 200 && pinRes.body.data.pinned === true, 'toggle note pin');

  const notesList = await req('/notes?sortBy=constructor&sortDir=bad', { headers: alexHdr });
  assert(notesList.status === 200 && notesList.body.summary.total_notes >= 22, 'notes allowlist sort & summary');

  // 4. Tasks: reject 'Overdue' status on write, compute is_overdue, stamp/clear completed_at server-side
  const badTask = await req('/tasks', {
    method: 'POST',
    headers: alexHdr,
    body: JSON.stringify({
      title: 'Invalid Overdue Status',
      due_date: new Date().toISOString(),
      status: 'Overdue',
    }),
  });
  assert(badTask.status === 400, 'reject Overdue status on task write');

  const pastDue = new Date(Date.now() - 86400000).toISOString();
  const taskRes = await req('/tasks', {
    method: 'POST',
    headers: alexHdr,
    body: JSON.stringify({
      title: 'Overdue Test Task',
      due_date: pastDue,
      status: 'Pending',
      priority: 'High',
      project_id: spawnedProject.id,
    }),
  });
  assert(taskRes.status === 201 && taskRes.body.data.is_overdue === true && taskRes.body.data.completed_at === null, 'computed is_overdue & null completed_at');
  tempTaskId = taskRes.body.data.id;

  const compRes = await req(`/tasks/${tempTaskId}`, {
    method: 'PUT',
    headers: alexHdr,
    body: JSON.stringify({
      title: 'Overdue Test Task',
      due_date: pastDue,
      status: 'Completed',
      priority: 'High',
      project_id: spawnedProject.id,
    }),
  });
  assert(compRes.status === 200 && compRes.body.data.completed_at !== null && compRes.body.data.is_overdue === false, 'server stamped completed_at');

  const reopenRes = await req(`/tasks/${tempTaskId}`, {
    method: 'PUT',
    headers: alexHdr,
    body: JSON.stringify({
      title: 'Overdue Test Task',
      due_date: pastDue,
      status: 'Pending',
      priority: 'High',
      project_id: spawnedProject.id,
    }),
  });
  assert(reopenRes.status === 200 && reopenRes.body.data.completed_at === null, 'cleared completed_at on reopen');

  // 5. Time Entries: server-computed duration_minutes + rate snapshot + update/delete
  const tStart = new Date(Date.now() - 90 * 60000).toISOString();
  const tEnd = new Date().toISOString();
  const teRes = await req('/time-entries', {
    method: 'POST',
    headers: alexHdr,
    body: JSON.stringify({
      project_id: spawnedProject.id,
      task_id: tempTaskId,
      description: 'Server duration check',
      started_at: tStart,
      ended_at: tEnd,
      duration_minutes: 9999, // must be ignored by server
      is_billable: true,
      hourly_rate_paise_snapshot: 250000,
    }),
  });
  assert(
    teRes.status === 201 &&
      teRes.body.data.duration_minutes === 90 &&
      Number(teRes.body.data.hourly_rate_paise_snapshot) === 250000,
    'server computed duration_minutes=90 and snapshotted rate'
  );
  tempTimeEntryId = teRes.body.data.id;

  const teUpdate = await req(`/time-entries/${tempTimeEntryId}`, {
    method: 'PUT',
    headers: alexHdr,
    body: JSON.stringify({
      project_id: spawnedProject.id,
      task_id: tempTaskId,
      description: 'Updated duration check',
      started_at: tStart,
      ended_at: tEnd,
      is_billable: true,
      hourly_rate_paise_snapshot: 300000,
    }),
  });
  assert(
    teUpdate.status === 200 && Number(teUpdate.body.data.hourly_rate_paise_snapshot) === 300000,
    'time entry update succeeds'
  );

  // 6. IDOR 404 checks on Note/Task/Project/TimeEntry linking
  const reg2 = await req('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Work IDOR', email: TEMP_EMAIL, password: 'Password123' }),
  });
  assert(reg2.status === 201, 'register u2');
  tempUserId = reg2.body.user.id;
  const u2Hdr = { Authorization: 'Bearer ' + reg2.body.token, 'Content-Type': 'application/json' };

  const idorNoteLink = await req('/notes', {
    method: 'POST',
    headers: u2Hdr,
    body: JSON.stringify({ content: 'Cross-user note', lead_id: alexLeadId }),
  });
  assert(idorNoteLink.status === 404, 'IDOR note link to lead returns 404');

  const idorNoteContact = await req('/notes', {
    method: 'POST',
    headers: u2Hdr,
    body: JSON.stringify({ content: 'Cross-user note', contact_id: alexContactId }),
  });
  assert(idorNoteContact.status === 404, 'IDOR note link to contact returns 404');

  const idorTaskProj = await req('/tasks', {
    method: 'POST',
    headers: u2Hdr,
    body: JSON.stringify({
      title: 'Cross-user task',
      due_date: new Date().toISOString(),
      project_id: spawnedProject.id,
    }),
  });
  assert(idorTaskProj.status === 404, 'IDOR task link to project returns 404');

  const idorTimeEntry = await req('/time-entries', {
    method: 'POST',
    headers: u2Hdr,
    body: JSON.stringify({
      project_id: spawnedProject.id,
      started_at: tStart,
      ended_at: tEnd,
      is_billable: true,
      hourly_rate_paise_snapshot: 150000,
    }),
  });
  assert(idorTimeEntry.status === 404, 'IDOR time entry on foreign project returns 404');

  const teDelete = await req(`/time-entries/${tempTimeEntryId}`, {
    method: 'DELETE',
    headers: alexHdr,
  });
  assert(teDelete.status === 200, 'time entry delete succeeds');
  tempTimeEntryId = null;

  console.log('ALL WORK MANAGEMENT, DEAL-WON SPAWN, SERVER TIME/COMPLETION, AND IDOR TESTS PASSED!');
} finally {
  if (tempTimeEntryId) await pool.query('DELETE FROM time_entries WHERE id = $1', [tempTimeEntryId]);
  if (tempTaskId) await pool.query('DELETE FROM tasks WHERE id = $1', [tempTaskId]);
  if (tempNoteId) await pool.query('DELETE FROM notes WHERE id = $1', [tempNoteId]);
  if (tempDealId) {
    await pool.query('DELETE FROM tasks WHERE related_deal_id = $1', [tempDealId]);
    await pool.query('DELETE FROM projects WHERE deal_id = $1', [tempDealId]);
    await pool.query('DELETE FROM deals WHERE id = $1', [tempDealId]);
  }
  if (tempAccountId) await pool.query('DELETE FROM accounts WHERE id = $1', [tempAccountId]);
  if (tempUserId) await pool.query('DELETE FROM users WHERE id = $1', [tempUserId]);
  await pool.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [TEMP_EMAIL]);
  await pool.end();
}
