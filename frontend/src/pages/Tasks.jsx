import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Circle,
  Clock,
  Flag,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { PRIORITY_LEVELS, TASK_STATUSES } from '../lib/constants';
import { formatDate, formatDateTime } from '../lib/format';
import {
  contactsService,
  dealsService,
  leadsService,
  projectsService,
  tasksService,
} from '../lib/services';
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  PaginationBar,
  TableSkeleton,
} from '../components/ui';

const taskFormSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(180),
  description: z.string().trim().max(5000).optional().nullable(),
  start_date: z.string().optional().nullable(),
  due_date: z.string().min(1, 'Due date is required'),
  status: z.enum(TASK_STATUSES).default('Pending'),
  priority: z.enum(PRIORITY_LEVELS).default('Medium'),
  related_lead_id: z.string().optional().nullable(),
  related_contact_id: z.string().optional().nullable(),
  related_deal_id: z.string().optional().nullable(),
  project_id: z.string().optional().nullable(),
  is_milestone: z.boolean().default(false),
});

const STATUS_TABS = [
  { key: 'all', label: 'All' },
  { key: 'Pending', label: 'Pending' },
  { key: 'In Progress', label: 'In Progress' },
  { key: 'Overdue', label: 'Overdue' },
  { key: 'Completed', label: 'Completed' },
];

const PRIORITY_TONE = {
  Low: 'neutral',
  Medium: 'warning',
  High: 'danger',
};

const toLocalDatetimeInput = (isoString) => {
  const d = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
};

const isSameLocalDay = (dateA, dateB) =>
  dateA.getFullYear() === dateB.getFullYear() &&
  dateA.getMonth() === dateB.getMonth() &&
  dateA.getDate() === dateB.getDate();

export default function Tasks() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, limit: 25, offset: 0 });
  const [summary, setSummary] = useState({
    total_tasks: 0,
    pending_tasks: 0,
    overdue_tasks: 0,
    completed_tasks: 0,
  });

  const [leadOptions, setLeadOptions] = useState([]);
  const [contactOptions, setContactOptions] = useState([]);
  const [dealOptions, setDealOptions] = useState([]);
  const [projectOptions, setProjectOptions] = useState([]);

  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const form = useForm({
    resolver: zodResolver(taskFormSchema),
    defaultValues: {
      title: '',
      description: '',
      start_date: '',
      due_date: toLocalDatetimeInput(),
      status: 'Pending',
      priority: 'Medium',
      related_lead_id: '',
      related_contact_id: '',
      related_deal_id: '',
      project_id: '',
      is_milestone: false,
    },
  });

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await tasksService.list({
        search: search.trim() || undefined,
        status: ['Pending', 'In Progress', 'Completed'].includes(tab) ? tab : undefined,
        overdue: tab === 'Overdue' ? 'true' : undefined,
        priority: priorityFilter || undefined,
        limit: 25,
        offset,
      });
      setTasks(res.data || []);
      setPagination(res.pagination || { total: 0, limit: 25, offset: 0 });
      setSummary(
        res.summary || {
          total_tasks: 0,
          pending_tasks: 0,
          overdue_tasks: 0,
          completed_tasks: 0,
        }
      );
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, [search, tab, priorityFilter, offset]);

  useEffect(() => {
    const timer = setTimeout(loadTasks, 200);
    return () => clearTimeout(timer);
  }, [loadTasks]);

  useEffect(() => {
    Promise.all([
      leadsService.list({ limit: 100, offset: 0 }),
      contactsService.list({ limit: 100, offset: 0 }),
      dealsService.list({ limit: 100, offset: 0 }),
      projectsService.list({ limit: 100, offset: 0 }),
    ])
      .then(([l, c, d, p]) => {
        setLeadOptions(l.data || []);
        setContactOptions(c.data || []);
        setDealOptions(d.data || []);
        setProjectOptions(p.data || []);
      })
      .catch(() => {});
  }, []);

  const urgencyGroups = useMemo(() => {
    const now = new Date();
    const groups = {
      overdue: [],
      today: [],
      upcoming: [],
      completed: [],
    };

    for (const task of tasks) {
      if (task.status === 'Completed') {
        groups.completed.push(task);
      } else if (task.is_overdue) {
        groups.overdue.push(task);
      } else if (isSameLocalDay(new Date(task.due_date), now)) {
        groups.today.push(task);
      } else {
        groups.upcoming.push(task);
      }
    }
    return groups;
  }, [tasks]);

  const completionPct =
    summary.total_tasks > 0
      ? Math.round((summary.completed_tasks / summary.total_tasks) * 100)
      : 0;

  const openCreateModal = () => {
    setEditingTask(null);
    form.reset({
      title: '',
      description: '',
      start_date: new Date().toISOString().slice(0, 10),
      due_date: toLocalDatetimeInput(),
      status: 'Pending',
      priority: 'Medium',
      related_lead_id: '',
      related_contact_id: '',
      related_deal_id: '',
      project_id: '',
      is_milestone: false,
    });
    setFormOpen(true);
  };

  const openEditModal = (task) => {
    setEditingTask(task);
    form.reset({
      title: task.title || '',
      description: task.description || '',
      start_date: task.start_date ? String(task.start_date).slice(0, 10) : '',
      due_date: toLocalDatetimeInput(task.due_date),
      status: task.status || 'Pending',
      priority: task.priority || 'Medium',
      related_lead_id: task.related_lead_id || '',
      related_contact_id: task.related_contact_id || '',
      related_deal_id: task.related_deal_id || '',
      project_id: task.project_id || '',
      is_milestone: Boolean(task.is_milestone),
    });
    setFormOpen(true);
  };

  const onSubmit = async (values) => {
    setSaving(true);
    try {
      const payload = {
        title: values.title,
        description: values.description || null,
        start_date: values.start_date || null,
        due_date: new Date(values.due_date).toISOString(),
        status: values.status,
        priority: values.priority,
        related_lead_id: values.related_lead_id || null,
        related_contact_id: values.related_contact_id || null,
        related_deal_id: values.related_deal_id || null,
        project_id: values.project_id || null,
        is_milestone: Boolean(values.is_milestone),
      };

      if (editingTask) {
        await tasksService.update(editingTask.id, payload);
        toast.success('Task updated.');
      } else {
        await tasksService.create(payload);
        toast.success('Task created.');
      }
      setFormOpen(false);
      loadTasks();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save task.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleComplete = async (task) => {
    const nextStatus = task.status === 'Completed' ? 'Pending' : 'Completed';
    try {
      await tasksService.update(task.id, {
        title: task.title,
        description: task.description || null,
        start_date: task.start_date ? String(task.start_date).slice(0, 10) : null,
        due_date: task.due_date,
        status: nextStatus,
        priority: task.priority,
        related_lead_id: task.related_lead_id || null,
        related_contact_id: task.related_contact_id || null,
        related_deal_id: task.related_deal_id || null,
        project_id: task.project_id || null,
        is_milestone: Boolean(task.is_milestone),
      });
      toast.success(
        nextStatus === 'Completed' ? 'Task marked Completed.' : 'Task reopened.'
      );
      loadTasks();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update task status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await tasksService.remove(deleteTarget.id);
      toast.success('Task deleted.');
      setDeleteTarget(null);
      loadTasks();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete task.');
    } finally {
      setDeleting(false);
    }
  };

  const renderGroup = (title, items, toneClass, Icon) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-2.5">
        <div className="flex items-center gap-2">
          <Icon className={`h-4 w-4 ${toneClass}`} />
          <h2 className={`text-sm font-semibold ${toneClass}`}>
            {title} ({items.length})
          </h2>
        </div>

        <div className="fp-card divide-y divide-[var(--border-subtle)]">
          {items.map((task) => (
            <div
              key={task.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--bg-subtle)]/60 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => handleToggleComplete(task)}
                  aria-label={
                    task.status === 'Completed' ? 'Reopen task' : 'Mark task completed'
                  }
                  className="mt-0.5 text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                >
                  {task.status === 'Completed' ? (
                    <CheckCircle2 className="h-5 w-5 text-[var(--success)]" />
                  ) : (
                    <Circle className="h-5 w-5" />
                  )}
                </button>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`font-medium text-sm ${
                        task.status === 'Completed'
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {task.title}
                    </p>
                    {task.is_milestone && (
                      <Badge tone="sky">
                        <Flag className="h-3 w-3" /> Milestone
                      </Badge>
                    )}
                    {task.is_overdue && <Badge tone="danger">Overdue</Badge>}
                    <Badge tone={PRIORITY_TONE[task.priority] || 'neutral'}>
                      {task.priority}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span>Due: {formatDateTime(task.due_date)}</span>
                    {task.completed_at && (
                      <span className="text-[var(--success)]">
                        Completed: {formatDateTime(task.completed_at)}
                      </span>
                    )}
                    {task.project_name && (
                      <button
                        type="button"
                        onClick={() => navigate(`/projects?open=${task.project_id}`)}
                        className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        <FolderKanban className="h-3 w-3" />
                        {task.project_name}
                      </button>
                    )}
                    {task.deal_title && (
                      <button
                        type="button"
                        onClick={() => navigate(`/pipeline?open=${task.related_deal_id}`)}
                        className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        <Briefcase className="h-3 w-3" />
                        {task.deal_title}
                      </button>
                    )}
                    {task.lead_name && <span>Lead: {task.lead_name}</span>}
                    {task.contact_name && <span>Contact: {task.contact_name}</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditModal(task)}
                  aria-label="Edit task"
                  className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(task)}
                  aria-label="Delete task"
                  className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Follow-Up Tasks</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Urgency-grouped follow-up queue with live overdue detection and server-stamped completions.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          New Task
        </Button>
      </div>

      {/* Completion Progress Bar */}
      <div className="fp-card p-4 space-y-2">
        <div className="flex items-center justify-between text-xs font-medium">
          <span className="text-[var(--text-secondary)]">Overall Task Completion</span>
          <span className="text-[var(--accent)] font-semibold">
            {summary.completed_tasks} / {summary.total_tasks} ({completionPct}%)
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-all"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </div>

      {/* 4 KPI Tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Total Tasks</p>
          <p className="mt-1 text-2xl font-bold">{summary.total_tasks}</p>
        </div>
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Pending / Active</p>
          <p className="mt-1 text-2xl font-bold text-[var(--accent)]">{summary.pending_tasks}</p>
        </div>
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Overdue</p>
          <p className="mt-1 text-2xl font-bold text-[var(--danger)]">{summary.overdue_tasks}</p>
        </div>
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Completed</p>
          <p className="mt-1 text-2xl font-bold text-[var(--success)]">
            {summary.completed_tasks}
          </p>
        </div>
      </div>

      {/* Status Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setOffset(0);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                tab === t.key
                  ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setOffset(0);
              }}
              placeholder="Search tasks..."
              className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setOffset(0);
            }}
            className="h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="">All Priorities</option>
            {PRIORITY_LEVELS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Grouped Task Queue */}
      {loading ? (
        <TableSkeleton rows={6} cols={3} />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title={search || tab !== 'all' || priorityFilter ? 'No matching tasks' : 'No tasks yet'}
          description={
            search || tab !== 'all' || priorityFilter
              ? 'Try clearing filters to view other follow-up tasks.'
              : 'Create your first follow-up task to stay ahead of deal and renewal deadlines.'
          }
          actionLabel={!search && tab === 'all' && !priorityFilter ? 'Create Task' : undefined}
          onAction={!search && tab === 'all' && !priorityFilter ? openCreateModal : undefined}
        />
      ) : (
        <div className="space-y-6">
          {renderGroup('Overdue', urgencyGroups.overdue, 'text-[var(--danger)]', AlertTriangle)}
          {renderGroup('Due Today', urgencyGroups.today, 'text-[var(--warning)]', Clock)}
          {renderGroup('Upcoming', urgencyGroups.upcoming, 'text-[var(--accent)]', Clock)}
          {renderGroup('Completed', urgencyGroups.completed, 'text-[var(--success)]', CheckCircle2)}
          <PaginationBar pagination={pagination} onPageChange={setOffset} />
        </div>
      )}

      {/* Create / Edit Task Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingTask ? 'Edit Task' : 'New Follow-Up Task'}
        subtitle="Schedule due date, priority, milestone flag, and CRM links."
        maxWidth="max-w-xl"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Task Title *
            </label>
            <input
              type="text"
              {...form.register('title')}
              placeholder="Send revised SLA to Evergreen Waste"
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
                Start Date (Optional)
              </label>
              <input
                type="date"
                {...form.register('start_date')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Due Date & Time *
              </label>
              <input
                type="datetime-local"
                {...form.register('due_date')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
              {form.formState.errors.due_date && (
                <p className="mt-1 text-xs text-[var(--danger)]">
                  {form.formState.errors.due_date.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Status
              </label>
              <select
                {...form.register('status')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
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
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                {PRIORITY_LEVELS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Project
              </label>
              <select
                {...form.register('project_id')}
                className="h-9.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">None</option>
                {projectOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Deal
              </label>
              <select
                {...form.register('related_deal_id')}
                className="h-9.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">None</option>
                {dealOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Lead
              </label>
              <select
                {...form.register('related_lead_id')}
                className="h-9.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">None</option>
                {leadOptions.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Contact
              </label>
              <select
                {...form.register('related_contact_id')}
                className="h-9.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">None</option>
                {contactOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Description
            </label>
            <textarea
              rows={2}
              {...form.register('description')}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              {...form.register('is_milestone')}
              className="rounded border-[var(--border-strong)] accent-[var(--accent)]"
            />
            Mark as Project Milestone
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingTask ? 'Save Changes' : 'Create Task'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Task"
        subtitle={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        maxWidth="max-w-md"
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete Task'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
