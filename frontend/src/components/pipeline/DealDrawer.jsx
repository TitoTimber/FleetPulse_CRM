import { useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  History,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDate, formatINR } from '../../lib/format';
import { contactsService, dealsService } from '../../lib/services';
import { Badge, Button, Drawer, TableSkeleton } from '../ui';
import { AiEmailComposer } from '../ai/AiEmailComposer';
import { AiSummaryPanel } from '../ai/AiSummaryPanel';

const STAGE_TONE = {
  New: 'sky',
  Qualified: 'warning',
  Proposal: 'neutral',
  Won: 'success',
  Lost: 'danger',
};

const PRIORITY_TONE = {
  Low: 'neutral',
  Medium: 'warning',
  High: 'danger',
};

export const DealDrawer = ({
  dealId,
  open,
  onClose,
  onEdit,
  onDelete,
  onDealUpdated,
}) => {
  const [deal, setDeal] = useState(null);
  const [loading, setLoading] = useState(false);
  const [allContacts, setAllContacts] = useState([]);
  const [selectedContactId, setSelectedContactId] = useState('');
  const [stakeholderRole, setStakeholderRole] = useState('Stakeholder');
  const [linking, setLinking] = useState(false);

  useEffect(() => {
    if (!open || !dealId) {
      setDeal(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    Promise.all([dealsService.get(dealId), contactsService.list({ limit: 100, offset: 0 })])
      .then(([dealRes, contactsRes]) => {
        if (cancelled) return;
        setDeal(dealRes.data);
        setAllContacts(contactsRes.data || []);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(err.response?.data?.message || 'Failed to load deal details.');
          onClose();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [dealId, open, onClose]);

  const handleAiUpdated = (updatedRecord) => {
    setDeal((prev) => (prev ? { ...prev, ...updatedRecord } : prev));
    if (onDealUpdated) onDealUpdated(updatedRecord);
  };

  const handleAddStakeholder = async (e) => {
    e.preventDefault();
    if (!selectedContactId || !deal) return;
    setLinking(true);
    try {
      const res = await dealsService.addContact(deal.id, {
        contact_id: selectedContactId,
        role: stakeholderRole,
      });
      setDeal(res.data);
      setSelectedContactId('');
      toast.success('Stakeholder linked to deal.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to link stakeholder.');
    } finally {
      setLinking(false);
    }
  };

  const handleRemoveStakeholder = async (contactId) => {
    if (!deal) return;
    try {
      const res = await dealsService.removeContact(deal.id, contactId);
      setDeal(res.data);
      toast.success('Stakeholder removed.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove stakeholder.');
    }
  };

  const availableContacts = allContacts.filter(
    (c) => !(deal?.stakeholders || []).some((s) => s.id === c.id)
  );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={deal?.title || 'Loading Deal...'}
      subtitle={deal ? `${deal.account_name || 'No Account'} (${deal.source})` : ''}
      width="max-w-2xl"
    >
      {loading || !deal ? (
        <TableSkeleton rows={4} cols={2} />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STAGE_TONE[deal.stage] || 'neutral'}>{deal.stage}</Badge>
              <Badge tone={PRIORITY_TONE[deal.priority] || 'neutral'}>{deal.priority}</Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => onEdit(deal)}>
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
              <Button variant="danger" size="sm" onClick={() => onDelete(deal)}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </div>
          </div>

          {/* Value & Dates Summary */}
          <div className="fp-card p-4 grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-[var(--text-muted)]">Deal Value</p>
              <p className="mt-0.5 text-xl font-bold text-[var(--accent)]">
                {formatINR(deal.value_paise)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">Expected Close</p>
              <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-medium">
                <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {formatDate(deal.expected_close_date)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">Account</p>
              <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-medium">
                <Building2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {deal.account_name || '-'}
              </p>
            </div>
          </div>

          {/* AI Summary & Risk Score */}
          <AiSummaryPanel entityType="deal" record={deal} onUpdated={handleAiUpdated} />

          {/* AI Email Composer */}
          <AiEmailComposer dealId={deal.id} />

          {/* Stakeholders (deal_contacts) */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Stakeholders
              </h3>
            </div>

            {deal.stakeholders?.length > 0 ? (
              <div className="space-y-2">
                {deal.stakeholders.map((s) => (
                  <div
                    key={s.id}
                    className="fp-card flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{s.name}</p>
                      <p className="text-xs text-[var(--text-muted)] truncate">
                        {s.role} ({s.email})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveStakeholder(s.id)}
                      aria-label={`Remove ${s.name}`}
                      className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">No stakeholders linked yet.</p>
            )}

            <form onSubmit={handleAddStakeholder} className="flex flex-wrap gap-2">
              <select
                value={selectedContactId}
                onChange={(e) => setSelectedContactId(e.target.value)}
                className="h-9 flex-1 min-w-[160px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">Select contact to link...</option>
                {availableContacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.company || c.email})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={stakeholderRole}
                onChange={(e) => setStakeholderRole(e.target.value)}
                placeholder="Role"
                className="h-9 w-36 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs focus:border-[var(--accent)] focus:outline-none"
              />
              <Button type="submit" size="sm" variant="outline" disabled={!selectedContactId || linking}>
                <Plus className="h-3.5 w-3.5" />
                Link
              </Button>
            </form>
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Deal Notes
            </h3>
            <p className="rounded-xl border border-[var(--border-subtle)] p-3.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
              {deal.notes || 'No notes recorded.'}
            </p>
          </div>

          {/* Stage Transitions History */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Stage History
              </h3>
            </div>
            <div className="space-y-1.5">
              {(deal.stage_transitions || []).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs"
                >
                  <span>
                    {t.from_stage ? `${t.from_stage} -> ${t.to_stage}` : `Created in ${t.to_stage}`}
                  </span>
                  <span className="text-[var(--text-muted)]">{formatDate(t.changed_at)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
};

