import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Building2, Kanban, Plus, Search, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { LEAD_SOURCES, PIPELINE_STAGES, PRIORITY_LEVELS } from '../lib/constants';
import { formatINR } from '../lib/format';
import { accountsService, aiService, dealsService } from '../lib/services';
import { Badge, Button, EmptyState, Modal, Skeleton } from '../components/ui';
import { DealDrawer } from '../components/pipeline/DealDrawer';

const dealFormSchema = z.object({
  title: z.string().trim().min(1, 'Deal title is required').max(160),
  account_id: z.string().optional().nullable(),
  stage: z.enum(PIPELINE_STAGES).default('New'),
  priority: z.enum(PRIORITY_LEVELS).default('Medium'),
  source: z.string().min(1).default('Website'),
  value_rupees: z.coerce.number().min(0, 'Value cannot be negative').default(0),
  expected_close_date: z.string().optional().nullable(),
  notes: z.string().trim().max(5000).optional().nullable(),
});

const PRIORITY_TONE = {
  Low: 'neutral',
  Medium: 'warning',
  High: 'danger',
};

const STAGE_ACCENT = {
  New: 'border-t-sky-500',
  Qualified: 'border-t-amber-500',
  Proposal: 'border-t-indigo-500',
  Won: 'border-t-emerald-500',
  Lost: 'border-t-rose-500',
};

const DealCardContent = ({ deal, onOpen, onSuggestNextStep, suggestingId }) => {
  const isSuggesting = suggestingId === deal.id;

  return (
    <div
      onClick={() => onOpen(deal.id)}
      className="group fp-card p-3.5 space-y-2.5 hover:border-[var(--accent)] cursor-grab active:cursor-grabbing transition-colors"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-[var(--text-primary)] leading-snug line-clamp-2">
          {deal.title}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-[var(--accent)]">
          {formatINR(deal.value_paise)}
        </span>
        <Badge tone={PRIORITY_TONE[deal.priority] || 'neutral'}>{deal.priority}</Badge>
      </div>

      {deal.account_name && (
        <p className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] truncate max-w-full">
          <Building2 className="h-3 w-3 shrink-0" />
          <span className="truncate">{deal.account_name}</span>
        </p>
      )}

      {/* Next action + hover AI Suggest Next Step */}
      <div className="pt-1 border-t border-[var(--border-subtle)]/70 space-y-1.5">
        {deal.ai_next_action ? (
          <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
            <span className="font-semibold text-[var(--accent)]">Next: </span>
            {deal.ai_next_action}
          </p>
        ) : (
          <p className="text-[11px] text-[var(--text-muted)] hidden group-hover:block">
            Hover action: run Gemini for next step
          </p>
        )}

        <div className="hidden group-hover:flex group-focus-within:flex items-center">
          <button
            type="button"
            disabled={isSuggesting}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onSuggestNextStep(deal.id);
            }}
            className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-1 text-[11px] font-medium text-[var(--accent)] hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className={`h-3 w-3 ${isSuggesting ? 'animate-spin' : ''}`} />
            {isSuggesting ? 'Suggesting...' : 'AI Suggest Next Step'}
          </button>
        </div>
      </div>
    </div>
  );
};

const SortableDealCard = ({ deal, onOpen, onSuggestNextStep, suggestingId }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: deal.id,
    data: { stage: deal.stage },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <DealCardContent
        deal={deal}
        onOpen={onOpen}
        onSuggestNextStep={onSuggestNextStep}
        suggestingId={suggestingId}
      />
    </div>
  );
};

const StageColumn = ({
  stage,
  deals,
  totalPaise,
  onOpenDeal,
  onSuggestNextStep,
  suggestingId,
}) => {
  const { setNodeRef, isOver } = useDroppable({ id: stage });

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col rounded-2xl border border-[var(--border-subtle)] border-t-4 ${
        STAGE_ACCENT[stage] || ''
      } bg-[var(--bg-subtle)]/70 p-3 min-h-[460px] transition-colors ${
        isOver ? 'ring-2 ring-[var(--accent)]/60' : ''
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">{stage}</h2>
          <Badge tone="neutral">{deals.length}</Badge>
        </div>
        <span className="text-xs font-semibold text-[var(--text-secondary)]">
          {formatINR(totalPaise)}
        </span>
      </div>

      <SortableContext items={deals.map((d) => d.id)} strategy={verticalListSortingStrategy}>
        <div className="flex-1 space-y-2.5">
          {deals.map((deal) => (
            <SortableDealCard
              key={deal.id}
              deal={deal}
              onOpen={onOpenDeal}
              onSuggestNextStep={onSuggestNextStep}
              suggestingId={suggestingId}
            />
          ))}
          {deals.length === 0 && (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-center text-xs text-[var(--text-muted)]">
              Drop deals here
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  );
};

export default function Pipeline() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [deals, setDeals] = useState([]);
  const [accountOptions, setAccountOptions] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeDragId, setActiveDragId] = useState(null);
  const [suggestingId, setSuggestingId] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [drawerDealId, setDrawerDealId] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const form = useForm({
    resolver: zodResolver(dealFormSchema),
    defaultValues: {
      title: '',
      account_id: '',
      stage: 'New',
      priority: 'Medium',
      source: 'Website',
      value_rupees: 100000,
      expected_close_date: '',
      notes: '',
    },
  });

  const loadPipeline = useCallback(async () => {
    setLoading(true);
    try {
      const [dealsRes, optRes] = await Promise.all([
        dealsService.list({
          search: search.trim() || undefined,
          sortBy: 'board_order',
          sortDir: 'asc',
          limit: 100,
          offset: 0,
        }),
        accountsService.options(),
      ]);
      setDeals(dealsRes.data || []);
      setAccountOptions(optRes.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load pipeline deals.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(loadPipeline, 200);
    return () => clearTimeout(timer);
  }, [loadPipeline]);

  useEffect(() => {
    const openId = searchParams.get('open');
    if (openId) {
      setDrawerDealId(openId);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const dealsByStage = useMemo(() => {
    const grouped = { New: [], Qualified: [], Proposal: [], Won: [], Lost: [] };
    for (const deal of deals) {
      if (grouped[deal.stage]) {
        grouped[deal.stage].push(deal);
      }
    }
    return grouped;
  }, [deals]);

  const activeDragDeal = useMemo(
    () => deals.find((d) => d.id === activeDragId) || null,
    [deals, activeDragId]
  );

  const handleDragStart = ({ active }) => {
    setActiveDragId(active.id);
  };

  const handleDragEnd = async ({ active, over }) => {
    setActiveDragId(null);
    if (!over) return;

    const draggedDeal = deals.find((d) => d.id === active.id);
    if (!draggedDeal) return;

    let targetStage = null;
    if (PIPELINE_STAGES.includes(over.id)) {
      targetStage = over.id;
    } else {
      const overDeal = deals.find((d) => d.id === over.id);
      targetStage = overDeal?.stage || null;
    }

    if (!targetStage) return;

    const previousDeals = deals;
    const sourceStage = draggedDeal.stage;

    let newTargetList;
    if (sourceStage === targetStage) {
      const colDeals = dealsByStage[sourceStage];
      const oldIdx = colDeals.findIndex((d) => d.id === active.id);
      const newIdx = PIPELINE_STAGES.includes(over.id)
        ? colDeals.length - 1
        : colDeals.findIndex((d) => d.id === over.id);
      if (oldIdx === -1 || newIdx === -1 || oldIdx === newIdx) return;
      newTargetList = arrayMove(colDeals, oldIdx, newIdx);
    } else {
      const targetCol = [...dealsByStage[targetStage]];
      const overIdx = PIPELINE_STAGES.includes(over.id)
        ? targetCol.length
        : targetCol.findIndex((d) => d.id === over.id);
      const updatedDeal = { ...draggedDeal, stage: targetStage };
      const insertAt = overIdx >= 0 ? overIdx : targetCol.length;
      targetCol.splice(insertAt, 0, updatedDeal);
      newTargetList = targetCol;
    }

    // Optimistically update board state
    const remaining = deals.filter(
      (d) => d.id !== active.id && !newTargetList.some((td) => td.id === d.id)
    );
    const reorderedTarget = newTargetList.map((d, idx) => ({
      ...d,
      stage: targetStage,
      board_order: idx,
    }));
    setDeals([...remaining, ...reorderedTarget]);

    try {
      await dealsService.reorder({
        dealId: active.id,
        targetStage,
        orderedIds: reorderedTarget.map((d) => d.id),
      });
      if (sourceStage !== targetStage) {
        toast.success(`Moved deal to ${targetStage}.`);
      }
      loadPipeline();
    } catch (err) {
      setDeals(previousDeals);
      toast.error(err.response?.data?.message || 'Failed to persist deal move.');
    }
  };

  const handleSuggestNextStep = async (dealId) => {
    setSuggestingId(dealId);
    try {
      const res = await aiService.dealSummary(dealId);
      if (res.record) {
        setDeals((prev) =>
          prev.map((d) => (d.id === dealId ? { ...d, ...res.record } : d))
        );
      }
      toast.success('AI next step updated.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'AI suggestion unavailable.');
    } finally {
      setSuggestingId(null);
    }
  };

  const openCreateModal = () => {
    setEditingDeal(null);
    form.reset({
      title: '',
      account_id: '',
      stage: 'New',
      priority: 'Medium',
      source: 'Website',
      value_rupees: 100000,
      expected_close_date: '',
      notes: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (deal) => {
    setEditingDeal(deal);
    form.reset({
      title: deal.title || '',
      account_id: deal.account_id || '',
      stage: deal.stage || 'New',
      priority: deal.priority || 'Medium',
      source: deal.source || 'Website',
      value_rupees: Math.round(Number(deal.value_paise || 0) / 100),
      expected_close_date: deal.expected_close_date
        ? String(deal.expected_close_date).slice(0, 10)
        : '',
      notes: deal.notes || '',
    });
    setFormOpen(true);
  };

  const onSubmit = async (values) => {
    setSaving(true);
    try {
      const payload = {
        title: values.title,
        account_id: values.account_id || null,
        stage: values.stage,
        priority: values.priority,
        source: values.source,
        value_paise: Math.round(Number(values.value_rupees || 0) * 100),
        expected_close_date: values.expected_close_date || null,
        notes: values.notes || null,
      };

      if (editingDeal) {
        await dealsService.update(editingDeal.id, payload);
        toast.success('Deal updated.');
        setDrawerDealId(editingDeal.id);
      } else {
        await dealsService.create(payload);
        toast.success('Deal created.');
      }
      setFormOpen(false);
      loadPipeline();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save deal.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await dealsService.remove(deleteTarget.id);
      toast.success('Deal deleted.');
      if (drawerDealId === deleteTarget.id) setDrawerDealId(null);
      setDeleteTarget(null);
      loadPipeline();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete deal.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Deals Pipeline</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Drag deals across stages to persist order, log transitions, and trigger AI next steps.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          New Deal
        </Button>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter deals by title or account..."
          className="h-9.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm focus:border-[var(--accent)] focus:outline-none"
        />
      </div>

      {/* Kanban Board (Deals only) */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-5">
          {PIPELINE_STAGES.map((st) => (
            <div key={st} className="fp-card p-4 space-y-3">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ))}
        </div>
      ) : deals.length === 0 && !search ? (
        <EmptyState
          icon={Kanban}
          title="No deals in your pipeline yet"
          description="Create a deal manually or convert a qualified lead to populate your Kanban board."
          actionLabel="Create Deal"
          onAction={openCreateModal}
        />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {PIPELINE_STAGES.map((stage) => {
              const colDeals = dealsByStage[stage];
              const colTotal = colDeals.reduce((sum, d) => sum + Number(d.value_paise || 0), 0);
              return (
                <StageColumn
                  key={stage}
                  stage={stage}
                  deals={colDeals}
                  totalPaise={colTotal}
                  onOpenDeal={(id) => setDrawerDealId(id)}
                  onSuggestNextStep={handleSuggestNextStep}
                  suggestingId={suggestingId}
                />
              );
            })}
          </div>

          <DragOverlay>
            {activeDragDeal ? (
              <div className="w-64 rotate-1 opacity-95">
                <DealCardContent
                  deal={activeDragDeal}
                  onOpen={() => {}}
                  onSuggestNextStep={() => {}}
                  suggestingId={null}
                />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* Create / Edit Deal Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingDeal ? 'Edit Deal' : 'New Deal'}
        subtitle="Set stage, INR value, linked account, and expected close date."
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Deal Title *
            </label>
            <input
              type="text"
              {...form.register('title')}
              placeholder="Apex Freight 120-Truck Rollout"
              className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
            {form.formState.errors.title && (
              <p className="mt-1 text-xs text-[var(--danger)]">
                {form.formState.errors.title.message}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Account
              </label>
              <select
                {...form.register('account_id')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">None</option>
                {accountOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Value (INR)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                {...form.register('value_rupees')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Stage
              </label>
              <select
                {...form.register('stage')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                {PIPELINE_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Priority
              </label>
              <select
                {...form.register('priority')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                {PRIORITY_LEVELS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Source
              </label>
              <select
                {...form.register('source')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Expected Close Date
            </label>
            <input
              type="date"
              {...form.register('expected_close_date')}
              className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Notes
            </label>
            <textarea
              rows={3}
              {...form.register('notes')}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingDeal ? 'Save Changes' : 'Create Deal'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Deal"
        subtitle={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        maxWidth="max-w-md"
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete Deal'}
          </Button>
        </div>
      </Modal>

      {/* Deal Detail Drawer */}
      <DealDrawer
        dealId={drawerDealId}
        open={Boolean(drawerDealId)}
        onClose={() => setDrawerDealId(null)}
        onEdit={(deal) => openEditModal(deal)}
        onDelete={(deal) => setDeleteTarget(deal)}
        onDealUpdated={(updated) =>
          setDeals((prev) => prev.map((d) => (d.id === updated.id ? { ...d, ...updated } : d)))
        }
      />
    </div>
  );
}

