// Local-dev verification script for core auth, accounts, contacts, leads, search, and tenant isolation.
import { pool } from '../backend/config/db.js';

const BASE = 'http://localhost:8000/api';
const TEMP_EMAIL = 'idor.tester@fleetpulse.in';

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

try {
  await pool.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [TEMP_EMAIL]);

  const h = await req('/health');
  assert(h.status === 200 && h.body.status === 'ok', 'health');

  const loginRes = await req('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'Alex@FleetPulse.io', password: 'Test@1234' }),
  });
  assert(loginRes.status === 200 && loginRes.body.token, 'demo login');
  const alexHdr = { Authorization: 'Bearer ' + loginRes.body.token, 'Content-Type': 'application/json' };

  const meRes = await req('/auth/me', { headers: alexHdr });
  assert(meRes.status === 200 && meRes.body.user.email === 'alex@fleetpulse.io', 'auth me');

  const accList = await req('/accounts?limit=5&offset=0', { headers: alexHdr });
  assert(accList.status === 200 && accList.body.data.length === 5 && accList.body.pagination.total >= 12, 'accounts pagination');
  const alexAccId = accList.body.data[0].id;

  const accDetail = await req('/accounts/' + alexAccId, { headers: alexHdr });
  assert(accDetail.status === 200 && Array.isArray(accDetail.body.data.contacts), 'account detail contacts');

  const conList = await req('/contacts?limit=5&offset=0&search=Apex', { headers: alexHdr });
  assert(conList.status === 200 && conList.body.data.length > 0 && conList.body.summary.total_contacts >= 26, 'contacts search & summary');
  const alexConId = conList.body.data[0].id;

  const fav1 = await req('/contacts/' + alexConId + '/favorite', { method: 'PATCH', headers: alexHdr });
  const fav2 = await req('/contacts/' + alexConId + '/favorite', { method: 'PATCH', headers: alexHdr });
  assert(fav1.status === 200 && fav2.status === 200 && fav1.body.data.favorite !== fav2.body.data.favorite, 'favorite toggle');

  const leadList = await req('/leads?limit=5&offset=0&sortBy=toString&sortDir=sideways', { headers: alexHdr });
  assert(leadList.status === 200 && leadList.body.data.length === 5 && leadList.body.kpis.total_leads >= 40, 'leads pagination, kpis & sort allowlist');
  const alexLeadId = leadList.body.data[0].id;

  const csvRes = await req('/leads/export?status=New', { headers: alexHdr });
  assert(csvRes.status === 200 && csvRes.body.includes('Value (INR)') && !csvRes.body.includes('$'), 'leads csv export');

  const searchRes = await req('/search?q=Apex', { headers: alexHdr });
  assert(searchRes.status === 200 && searchRes.body.data.accounts.length > 0, 'global search');

  const reg2 = await req('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'IDOR Tester', email: 'IDOR.Tester@FleetPulse.IN', password: 'Password123', company: 'Test Co' }),
  });
  assert(reg2.status === 201 && reg2.body.user.email === TEMP_EMAIL, 'register & lowercase email');
  tempUserId = reg2.body.user.id;
  const u2Hdr = { Authorization: 'Bearer ' + reg2.body.token, 'Content-Type': 'application/json' };

  for (const p of ['/accounts/' + alexAccId, '/contacts/' + alexConId, '/leads/' + alexLeadId]) {
    const g = await req(p, { headers: u2Hdr });
    assert(g.status === 404, 'IDOR GET 404 on ' + p);
    const d = await req(p, { method: 'DELETE', headers: u2Hdr });
    assert(d.status === 404, 'IDOR DELETE 404 on ' + p);
  }
  const idorFav = await req('/contacts/' + alexConId + '/favorite', { method: 'PATCH', headers: u2Hdr });
  assert(idorFav.status === 404, 'IDOR PATCH favorite 404');

  const idorBulk = await req('/leads/bulk-delete', {
    method: 'POST',
    headers: u2Hdr,
    body: JSON.stringify({ ids: [alexLeadId] }),
  });
  assert(idorBulk.status === 200 && idorBulk.body.deletedCount === 0, 'IDOR bulk delete deletes 0');

  const prof = await req('/auth/profile', {
    method: 'PUT',
    headers: u2Hdr,
    body: JSON.stringify({ name: 'Updated Name', company: 'New Co', email: 'hacked@evil.com', role: 'member' }),
  });
  assert(prof.status === 200 && prof.body.user.email === TEMP_EMAIL && prof.body.user.role === 'owner', 'profile locks email & role');

  const badPw = await req('/auth/password', {
    method: 'PUT',
    headers: u2Hdr,
    body: JSON.stringify({ currentPassword: 'WrongPassword', newPassword: 'Password456' }),
  });
  assert(badPw.status === 400, 'wrong current password returns 400');

  const goodPw = await req('/auth/password', {
    method: 'PUT',
    headers: u2Hdr,
    body: JSON.stringify({ currentPassword: 'Password123', newPassword: 'Password456' }),
  });
  assert(goodPw.status === 200, 'password change succeeds');

  console.log('ALL CORE API & IDOR VERIFICATIONS PASSED!');
} finally {
  if (tempUserId) {
    await pool.query('DELETE FROM users WHERE id = $1', [tempUserId]);
  }
  await pool.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [TEMP_EMAIL]);
  await pool.end();
}
