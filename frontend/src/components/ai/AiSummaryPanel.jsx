import { useState } from 'react';
import { RefreshCw, ShieldAlert, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { formatDateTime } from '../../lib/format';
import { aiService } from '../../lib/services';
import { Badge, Button } from '../ui';

const riskTone = (score) => {
  if (score === null || score === undefined) return 'neutral';
  if (score >= 70) return 'danger';
  if (score >= 40) return 'warning';
  return 'success';
};

export const AiSummaryPanel = ({ entityType, record, onUpdated }) => {
  const [loading, setLoading] = useState(false);
  const [suggestedPriority, setSuggestedPriority] = useState(null);

  const handleAnalyze = async () => {
    if (!record?.id) return;
    setLoading(true);
    try {
      const res =
        entityType === 'lead'
          ? await aiService.leadSummary(record.id)
          : await aiService.dealSummary(record.id);
      setSuggestedPriority(res.data?.suggestedPriority || null);
      if (onUpdated && res.record) {
        onUpdated(res.record);
      }
      toast.success('AI analysis updated and cached.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'AI analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const hasCached = Boolean(record?.ai_summary);

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--accent)]" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
            AI Summary & Risk Score
          </h3>
        </div>
        <Button variant="outline" size="sm" onClick={handleAnalyze} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Analyzing...' : hasCached ? 'Regenerate' : 'Generate AI Summary'}
        </Button>
      </div>

      {hasCached ? (
        <div className="space-y-2.5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={riskTone(record.ai_risk_score)}>
                <ShieldAlert className="h-3 w-3" />
                Risk Score: {record.ai_risk_score ?? '-'} / 100
              </Badge>
              {suggestedPriority && (
                <Badge tone="sky">Suggested Priority: {suggestedPriority}</Badge>
              )}
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              Generated: {formatDateTime(record.updated_at)}
            </span>
          </div>
          <p className="text-[var(--text-secondary)] leading-relaxed">{record.ai_summary}</p>
          {record.ai_next_action && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
              <span className="font-semibold text-[var(--accent)]">Next Best Action: </span>
              <span className="text-[var(--text-primary)]">{record.ai_next_action}</span>
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs text-[var(--text-muted)]">
          Run Gemini AI to generate an executive summary, 0-100 risk score, and concrete next step.
        </p>
      )}
    </div>
  );
};

