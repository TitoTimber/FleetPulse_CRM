// Local-dev verification script for dashboard analytics and AI sales insights.
import { pool } from '../backend/config/db.js';
import { generateSalesInsights } from '../backend/services/ai.service.js';

const BASE = 'http://localhost:8000/api';
const TEMP_EMAIL = 'dashboard.newuser@fleetpulse.in';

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

  // 1. Brand-new user zero-data analytics check (winRate === 0, no NaN/null)
  const regRes = await req('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'New Rep', email: TEMP_EMAIL, password: 'Password123' }),
  });
  assert(regRes.status === 201, 'register new user');
  tempUserId = regRes.body.user.id;
  const newHdr = { Authorization: 'Bearer ' + regRes.body.token, 'Content-Type': 'application/json' };

  const newOverview = await req('/analytics/overview', { headers: newHdr });
  assert(newOverview.status === 200, 'new user overview 200');
  const nd = newOverview.body.data;
  assert(nd.pipelineGoalPaise === 400000000, 'pipelineGoalPaise is 400000000');
  assert(nd.dealsSummary.winRate === 0 && !Number.isNaN(nd.dealsSummary.winRate), 'new user winRate is 0');
  assert(nd.dealsSummary.openPipelinePaise === 0, 'new user openPipelinePaise is 0');
  assert(nd.dealsSummary.totalWonPaise === 0, 'new user totalWonPaise is 0');
  assert(nd.dealsSummary.weeklyWonPaise === 0, 'new user weeklyWonPaise is 0');
  assert(Array.isArray(nd.pipelineByStage) && nd.pipelineByStage.length === 5, '5 stages present');
  assert(Array.isArray(nd.revenueTrend6m) && nd.revenueTrend6m.length === 6, '6 months revenue trend');
  assert(Array.isArray(nd.leadsEngagement.monthly) && nd.leadsEngagement.monthly.length === 6, '6 months leads trend');
  assert(Array.isArray(nd.leadsEngagement.annual) && nd.leadsEngagement.annual.length === 12, '12 months leads trend');

  // 2. Seeded demo user analytics check
  const loginRes = await req('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'alex@fleetpulse.io', password: 'Test@1234' }),
  });
  assert(loginRes.status === 200, 'alex login');
  const alexId = loginRes.body.user.id;
  const alexHdr = { Authorization: 'Bearer ' + loginRes.body.token, 'Content-Type': 'application/json' };

  const alexOverview = await req('/analytics/overview', { headers: alexHdr });
  assert(alexOverview.status === 200, 'alex overview 200');
  const ad = alexOverview.body.data;
  assert(ad.dealsSummary.openPipelinePaise > 0, 'alex has open pipeline');
  assert(ad.dealsSummary.totalWonPaise > 0, 'alex has total closed-won');
  assert(ad.dealsSummary.weeklyWonPaise > 0, 'alex has last-7-days closed-won');
  assert(ad.dealsSummary.winRate > 0, 'alex has non-zero winRate');
  assert(ad.topOpenDeals.length > 0, 'alex has top open deals');
  assert(ad.recentLeads.length === 6, 'alex has 6 recent leads');
  assert(ad.leadsBySource.length > 0, 'alex has leads by source');
  assert(ad.followUps.length > 0, 'alex has follow-ups');
  assert(ad.topContacts.length > 0, 'alex has top favorite contacts');

  // 3. POST /api/ai/sales-insights check
  const insightsRes = await req('/ai/sales-insights', {
    method: 'POST',
    headers: alexHdr,
    body: JSON.stringify({ prompt: 'Highlight Q4 closing priorities' }),
  });
  console.log('Sales Insights HTTP:', insightsRes.status);
  assert(insightsRes.status === 200 || insightsRes.status === 503, 'sales-insights returns 200 or 503');
  if (insightsRes.status === 200) {
    const ins = insightsRes.body.data;
    assert(typeof ins.headline === 'string' && ins.headline.length > 0, 'insights headline present');
    assert(Array.isArray(ins.insights) && ins.insights.length > 0, 'insights array populated');
    assert(Array.isArray(ins.recommendations) && ins.recommendations.length > 0, 'recommendations populated');
    assert(typeof ins.healthScore === 'number' && ins.healthScore >= 0 && ins.healthScore <= 100, 'healthScore 0-100');
    assert(!JSON.stringify(ins).includes('\u2014'), 'no em dash in insights');
  }

  // 4. Verify missing GEMINI_API_KEY gracefully throws 503 (never crashes)
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  let caughtMissingKey503 = false;
  try {
    await generateSalesInsights(alexId, '');
  } catch (err) {
    caughtMissingKey503 = err.statusCode === 503;
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    else delete process.env.GEMINI_API_KEY;
  }
  assert(caughtMissingKey503, 'missing GEMINI_API_KEY throws 503');

  console.log('ALL DASHBOARD ANALYTICS & AI SALES INSIGHTS TESTS PASSED!');
} finally {
  if (tempUserId) await pool.query('DELETE FROM users WHERE id = $1', [tempUserId]);
  await pool.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [TEMP_EMAIL]);
  await pool.end();
}
