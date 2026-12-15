import { useState } from 'react';
import { Check, Copy, Mail, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { aiService } from '../../lib/services';
import { Button } from '../ui';

const PURPOSES = [
  'Discovery Follow-Up',
  'Send Pricing Proposal',
  'Re-engage Stalled Prospect',
  'Executive Check-In',
  'Contract & Onboarding Kickoff',
];

const TONES = ['Professional', 'Consultative', 'Friendly', 'Urgent'];

export const AiEmailComposer = ({ leadId = null, dealId = null }) => {
  const [purpose, setPurpose] = useState(PURPOSES[0]);
  const [tone, setTone] = useState(TONES[0]);
  const [generating, setGenerating] = useState(false);
  const [draft, setDraft] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await aiService.generateEmail({
        ...(leadId ? { leadId } : {}),
        ...(dealId ? { dealId } : {}),
        purpose,
        tone,
      });
      setDraft(res.data);
      setCopied(false);
      toast.success('Email draft generated.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate email.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!draft) return;
    const text = `Subject: ${draft.subject}\n\n${draft.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success('Email copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Clipboard copy unavailable.');
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Mail className="h-4 w-4 text-[var(--accent)]" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
          AI Email Composer
        </h3>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <div>
          <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
            Purpose
          </label>
          <select
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs focus:border-[var(--accent)] focus:outline-none"
          >
            {PURPOSES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
            Tone
          </label>
          <select
            value={tone}
            onChange={(e) => setTone(e.target.value)}
            className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs focus:border-[var(--accent)] focus:outline-none"
          >
            {TONES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button size="sm" onClick={handleGenerate} disabled={generating}>
          <Sparkles className="h-3.5 w-3.5" />
          {generating ? 'Drafting...' : 'Draft with Gemini'}
        </Button>
        {draft && (
          <Button variant="outline" size="sm" onClick={handleCopy}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Email'}
          </Button>
        )}
      </div>

      {draft && (
        <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)]">
              Subject
            </label>
            <input
              type="text"
              value={draft.subject}
              onChange={(e) => setDraft((prev) => ({ ...prev, subject: e.target.value }))}
              className="mt-1 h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs font-medium focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)]">
              Body
            </label>
            <textarea
              rows={6}
              value={draft.body}
              onChange={(e) => setDraft((prev) => ({ ...prev, body: e.target.value }))}
              className="mt-1 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2.5 text-xs leading-relaxed focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
};

