import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  Clock,
  RefreshCw,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatDateTime, formatINR, formatINRCompact, getInitials } from '../lib/format';
import { aiService, analyticsService } from '../lib/services';
import { Badge, Button, EmptyState, Skeleton } from '../components/ui';

const SOURCE_COLORS = ['#0284c7', '#0ea5e9', '#10b981', '#f59e0b', '#6366f1', '#ec4899'];

const STAGE_BAR_COLORS = {
  New: 'bg-sky-500',
  Qualified: 'bg-amber-500',
  Proposal: 'bg-indigo-500',
  Won: 'bg-emerald-500',
  Lost: 'bg-rose-500',
};

const CurrencyTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="fp-elevated px-3 py-2 text-xs">
      <p className="font-semibold text-[var(--text-primary)]">{label}</p>
      {payload.map((entry) => (
        <p key={entry.dataKey} className="mt-0.5 text-[var(--text-secondary)]">
          {entry.name}:{' '}
          <span className="font-semibold text-[var(--accent)]">
            {entry.dataKey === 'wonPaise' ? formatINR(entry.value) : entry.value}
          </span>
        </p>
      ))}
    </div>
  );
};

const SourceTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="fp-elevated px-3 py-2 text-xs">
      <p className="font-semibold text-[var(--text-primary)]">{item.source}</p>
      <p className="mt-0.5 text-[var(--text-secondary)]">
        {item.count} leads ({formatINR(item.valuePaise)})
      </p>
    </div>
  );
};

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [leadsRange, setLeadsRange] = useState('monthly');

  const [insightPrompt, setInsightPrompt] = useState('');
  const [insights, setInsights] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [aiUnavailableMsg, setAiUnavailableMsg] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await analyticsService.overview();
      setOverview(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load executive analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleGenerateInsights = async (e) => {
    e?.preventDefault?.();
    setInsightsLoading(true);
    setAiUnavailableMsg('');
    try {
      const res = await aiService.salesInsights(insightPrompt);
      setInsights(res.data);
      toast.success('AI sales insights generated.');
    } catch (err) {
      const msg = err.response?.data?.message || 'AI insights are currently unavailable.';
      if (err.response?.status === 503) {
        setAiUnavailableMsg(msg);
      } else {
        toast.error(msg);
      }
    } finally {
      setInsightsLoading(false);
    }
  };

  if (loading || !overview) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-9 w-28" />
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="fp-card p-5 space-y-3">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-4 w-32" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const {
    pipelineGoalPaise,
    dealsSummary,
    pipelineByStage,
    revenueTrend6m,
    topOpenDeals,
    leadsEngagement,
    recentLeads,
    leadsBySource,
    followUps,
    topContacts,
  } = overview;

  const hasWonTrend = revenueTrend6m.some((m) => m.wonPaise > 0);
  const engagementSeries =
    leadsRange === 'annual' ? leadsEngagement.annual : leadsEngagement.monthly;
  const hasLeadsTrend = engagementSeries.some((m) => m.count > 0);
  const maxStagePaise = Math.max(1, ...pipelineByStage.map((s) => s.totalPaise));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Executive Dashboard</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Live revenue pulse, lead velocity, and priority actions for {user?.name || 'your team'}.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadOverview}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Data
        </Button>
      </div>

      {/* 3-Column Executive Grid */}
      <div className="grid gap-6 lg:grid-cols-3 items-start">
        {/* Column 1: Deals & Revenue */}
        <div className="space-y-6">
          {/* Pipeline Goal Hero Card */}
          <section className="fp-card p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Open Pipeline vs Goal
                </p>
                <p className="mt-1 text-3xl font-bold text-[var(--accent)]">
                  {formatINR(dealsSummary.openPipelinePaise)}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Goal: {formatINR(pipelineGoalPaise)} ({dealsSummary.goalProgressPct}%)
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Target className="h-5 w-5" />
              </div>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all"
                style={{ width: `${dealsSummary.goalProgressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
              <div>
                <p className="text-[var(--text-muted)]">Total Won</p>
                <p className="mt-0.5 font-semibold text-sm text-[var(--success)]">
                  {formatINR(dealsSummary.totalWonPaise)}
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Last 7 Days</p>
                <p className="mt-0.5 font-semibold text-sm text-[var(--text-primary)]">
                  {formatINR(dealsSummary.weeklyWonPaise)}
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Win Rate</p>
                <p className="mt-0.5 font-semibold text-sm text-[var(--text-primary)]">
                  {dealsSummary.winRate}%
                </p>
              </div>
            </div>
          </section>

          {/* Revenue Goal 6-Month Won Area Chart */}
          <section className="fp-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-sm font-semibold">Closed-Won Revenue (6 Months)</h2>
              </div>
            </div>

            {!hasWonTrend ? (
              <EmptyState
                icon={TrendingUp}
                title="No closed-won deals yet"
                description="Won deals over the past 6 months will chart here automatically."
                actionLabel="Open Pipeline"
                onAction={() => navigate('/pipeline')}
              />
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={revenueTrend6m} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="wonRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0284c7" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#0284c7" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v) => formatINRCompact(v)}
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={56}
                    />
                    <Tooltip content={<CurrencyTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="wonPaise"
                      name="Won Revenue"
                      stroke="#0284c7"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#wonRevenueGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Pipeline by Stage Funnel */}
          <section className="fp-card p-5 space-y-3">
            <h2 className="text-sm font-semibold">Pipeline by Stage</h2>
            {dealsSummary.openDealsCount + dealsSummary.wonCount + dealsSummary.lostCount === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Create your first deal on the Pipeline board to see stage totals.
              </p>
            ) : (
              <div className="space-y-3">
                {pipelineByStage.map((s) => {
                  const widthPct =
                    s.totalPaise > 0 ? Math.max(6, Math.round((s.totalPaise / maxStagePaise) * 100)) : 0;
                  return (
                    <div key={s.stage} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[var(--text-primary)]">
                          {s.stage} ({s.count})
                        </span>
                        <span className="font-semibold text-[var(--text-secondary)]">
                          {formatINR(s.totalPaise)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className={`h-full rounded-full ${STAGE_BAR_COLORS[s.stage] || 'bg-sky-500'}`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Column 2: Leads Velocity & Activity */}
        <div className="space-y-6">
          {/* Pipeline Engagement Bar Chart (Monthly / Annual toggle) */}
          <section className="fp-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Pipeline Engagement (New Leads)</h2>
              <div className="inline-flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setLeadsRange('monthly')}
                  className={`rounded-md px-2 py-1 font-medium cursor-pointer ${
                    leadsRange === 'monthly'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  6M
                </button>
                <button
                  type="button"
                  onClick={() => setLeadsRange('annual')}
                  className={`rounded-md px-2 py-1 font-medium cursor-pointer ${
                    leadsRange === 'annual'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  12M
                </button>
              </div>
            </div>

            {!hasLeadsTrend ? (
              <EmptyState
                icon={Users}
                title="No leads captured yet"
                description="New inbound leads will plot here by month."
                actionLabel="Add Lead"
                onAction={() => navigate('/leads')}
              />
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={engagementSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<CurrencyTooltip />} />
                    <Bar
                      dataKey="count"
                      name="New Leads"
                      fill="#0ea5e9"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Leads by Source Donut */}
          <section className="fp-card p-5 space-y-3">
            <h2 className="text-sm font-semibold">Leads by Source</h2>
            {leadsBySource.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Add leads to visualize acquisition channel mix.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 items-center">
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={leadsBySource}
                        dataKey="count"
                        nameKey="source"
                        innerRadius={38}
                        outerRadius={62}
                        paddingAngle={3}
                      >
                        {leadsBySource.map((entry, idx) => (
                          <Cell
                            key={entry.source}
                            fill={SOURCE_COLORS[idx % SOURCE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<SourceTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-1.5 text-xs">
                  {leadsBySource.map((s, idx) => (
                    <div key={s.source} className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: SOURCE_COLORS[idx % SOURCE_COLORS.length] }}
                        />
                        <span className="truncate text-[var(--text-secondary)]">{s.source}</span>
                      </span>
                      <span className="font-semibold text-[var(--text-primary)]">{s.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Lead Activity Table (6 most recently updated leads) */}
          <section className="fp-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Recent Lead Activity</h2>
              <button
                type="button"
                onClick={() => navigate('/leads')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                View all <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>

            {recentLeads.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No recent lead updates.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 pr-2 font-medium">Lead</th>
                      <th className="py-2 px-2 font-medium">Status</th>
                      <th className="py-2 pl-2 text-right font-medium">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {recentLeads.map((lead) => (
                      <tr
                        key={lead.id}
                        onClick={() => navigate(`/leads?open=${lead.id}`)}
                        className="hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        <td className="py-2.5 pr-2">
                          <p className="font-medium text-[var(--text-primary)] truncate max-w-[140px]">
                            {lead.name}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[140px]">
                            {lead.company}
                          </p>
                        </td>
                        <td className="py-2.5 px-2">
                          <Badge tone={lead.status === 'Won' ? 'success' : 'sky'}>
                            {lead.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 pl-2 text-right font-semibold text-[var(--text-primary)]">
                          {formatINR(lead.value_paise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Column 3: AI Insights, Top Open Deals, Follow-Ups & Top Contacts */}
        <div className="space-y-6">
          {/* AI Sales Insights */}
          <section className="fp-card p-5 space-y-3 border-[var(--accent)]/40">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-sm font-semibold">AI Sales Insights</h2>
              </div>
              {insights && (
                <Badge
                  tone={
                    insights.healthScore >= 70
                      ? 'success'
                      : insights.healthScore >= 40
                      ? 'warning'
                      : 'danger'
                  }
                >
                  Health: {insights.healthScore}/100
                </Badge>
              )}
            </div>

            <form onSubmit={handleGenerateInsights} className="space-y-2">
              <input
                type="text"
                value={insightPrompt}
                onChange={(e) => setInsightPrompt(e.target.value)}
                placeholder="Optional focus (e.g. Q1 closing risks)..."
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs focus:border-[var(--accent)] focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2">
                <Button type="submit" size="sm" disabled={insightsLoading}>
                  <RefreshCw className={`h-3.5 w-3.5 ${insightsLoading ? 'animate-spin' : ''}`} />
                  {insightsLoading
                    ? 'Analyzing...'
                    : insights
                    ? 'Regenerate'
                    : 'Generate Insights'}
                </Button>
                {insights?.generatedAt && (
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Generated: {formatDateTime(insights.generatedAt)}
                  </span>
                )}
              </div>
            </form>

            {aiUnavailableMsg ? (
              <div className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning-soft)] p-3 text-xs text-[var(--warning)]">
                {aiUnavailableMsg}
              </div>
            ) : insights ? (
              <div className="space-y-3 text-xs">
                <p className="font-semibold text-sm text-[var(--text-primary)]">
                  {insights.headline}
                </p>
                {insights.insights?.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold uppercase tracking-wider text-[10px] text-[var(--text-muted)]">
                      Key Observations
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
                      {insights.insights.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {insights.recommendations?.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold uppercase tracking-wider text-[10px] text-[var(--text-muted)]">
                      Recommendations
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-[var(--text-primary)]">
                      {insights.recommendations.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">
                Ask Gemini to diagnose pipeline bottlenecks, stage risks, and next-week actions.
              </p>
            )}
          </section>

          {/* Top Open Deals */}
          <section className="fp-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-sm font-semibold">Top Open Deals</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/pipeline')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                Kanban <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>

            {topOpenDeals.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No open deals in pipeline.</p>
            ) : (
              <div className="space-y-2">
                {topOpenDeals.map((deal) => (
                  <button
                    key={deal.id}
                    type="button"
                    onClick={() => navigate(`/pipeline?open=${deal.id}`)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:border-[var(--accent)] cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {deal.title}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {deal.account_name || 'No Account'} | {deal.stage}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-[var(--accent)] shrink-0">
                      {formatINR(deal.value_paise)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Upcoming & Overdue Follow-Ups */}
          <section className="fp-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-sm font-semibold">Follow-Up Queue</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/tasks')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                All Tasks <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>

            {followUps.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No pending or overdue follow-ups.</p>
            ) : (
              <div className="space-y-2">
                {followUps.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => navigate('/tasks')}
                    className="w-full rounded-xl border border-[var(--border-subtle)] px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-subtle)] cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                        {task.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Due: {formatDate(task.due_date)}
                      </p>
                    </div>
                    {task.is_overdue ? (
                      <Badge tone="danger">
                        <AlertTriangle className="h-3 w-3" /> Overdue
                      </Badge>
                    ) : (
                      <Badge tone="neutral">
                        <Clock className="h-3 w-3" /> {task.priority}
                      </Badge>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Top Contacts (Favorites) */}
          <section className="fp-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-amber-400 fill-amber-400" />
                <h2 className="text-sm font-semibold">Top Contacts</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/contacts')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                Directory <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>

            {topContacts.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Star favorite contacts in the directory to pin them here.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {topContacts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => navigate(`/contacts?open=${c.id}`)}
                    title={`${c.name} (${c.company || c.email})`}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] py-1 pl-1 pr-3 text-xs hover:border-[var(--accent)] cursor-pointer transition-colors"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-semibold text-[var(--accent-foreground)]">
                      {getInitials(c.name)}
                    </span>
                    <span className="font-medium text-[var(--text-primary)]">{c.name}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
