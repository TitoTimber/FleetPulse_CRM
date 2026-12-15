import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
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
import { PROJECT_STATUSES } from '../lib/constants';
import { formatDate, formatDateTime, formatINR } from '../lib/format';
import {
  accountsService,
  dealsService,
  projectsService,
  tasksService,
  timeEntriesService,
} from '../lib/services';
import {
  Badge,
  Button,
  ColumnToggle,
  Drawer,
  EmptyState,
  Modal,
  PaginationBar,
  TableSkeleton,
} from '../components/ui';

const projectFormSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required').max(160),
  account_id: z.string().optional().nullable(),
  deal_id: z.string().optional().nullable(),
  status: z.enum(PROJECT_STATUSES).default('Planning'),
  budget_hours: z.coerce.number().min(0, 'Budget hours must be 0 or greater').default(20),
  start_date: z.string().min(1, 'Start date is required'),
  target_end_date: z.string().min(1, 'Target end date is required'),
  description: z.string().trim().max(5000).optional().nullable(),
});

const timeFormSchema = z.object({
  task_id: z.string().optional().nullable(),
  description: z.string().trim().max(240).optional().nullable(),
  started_at: z.string().min(1, 'Start time is required'),
  ended_at: z.string().min(1, 'End time is required'),
  is_billable: z.boolean().default(true),
  hourly_rate_rupees: z.coerce.number().min(0, 'Rate cannot be negative').default(2500),
});

const STATUS_TONE = {
  Planning: 'sky',
  Active: 'success',
  'On Hold': 'warning',
  Completed: 'neutral',
};

const ALL_COLUMNS = [
  { key: 'name', label: 'Project' },
  { key: 'account_name', label: 'Account' },
  { key: 'status', label: 'Status' },
  { key: 'hours', label: 'Logged / Budget' },
  { key: 'timeline', label: 'Timeline' },
  { key: 'deal_title', label: 'Deal' },
  { key: 'milestones', label: 'Milestones' },
];

const DEFAULT_VISIBLE_KEYS = ['name', 'account_name', 'status', 'hours', 'timeline'];

const formatMinutes = (mins = 0) => {
  const m = Number(mins || 0);
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return `${h}h ${rem}m`;
};

const toDatetimeLocal = (date) => {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
};

export default function Projects() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [projects, setProjects] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, limit: 25, offset: 0 });
  const [accountOptions, setAccountOptions] = useState([]);
  const [dealOptions, setDealOptions] = useState([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const [visibleCols, setVisibleCols] = useState(DEFAULT_VISIBLE_KEYS);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [drawerProject, setDrawerProject] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  const [timeModalOpen, setTimeModalOpen] = useState(false);
  const [savingTime, setSavingTime] = useState(false);

  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDue, setMilestoneDue] = useState('');
  const [addingMilestone, setAddingMilestone] = useState(false);

  const projectForm = useForm({
    resolver: zodResolver(projectFormSchema),
    defaultValues: {
      name: '',
      account_id: '',
      deal_id: '',
      status: 'Planning',
      budget_hours: 20,
      start_date: new Date().toISOString().slice(0, 10),
      target_end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      description: '',
    },
  });

  const timeForm = useForm({
    resolver: zodResolver(timeFormSchema),
    defaultValues: {
      task_id: '',
      description: '',
      started_at: toDatetimeLocal(Date.now() - 3600000),
      ended_at: toDatetimeLocal(Date.now()),
      is_billable: true,
      hourly_rate_rupees: 2500,
    },
  });

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const [projRes, accRes, dealRes] = await Promise.all([
        projectsService.list({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          limit: 25,
          offset,
        }),
        accountsService.options(),
        dealsService.list({ limit: 100, offset: 0 }),
      ]);
      setProjects(projRes.data || []);
      setPagination(projRes.pagination || { total: 0, limit: 25, offset: 0 });
      setAccountOptions(accRes.data || []);
      setDealOptions(dealRes.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load projects.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, offset]);

  useEffect(() => {
    const timer = setTimeout(loadProjects, 200);
    return () => clearTimeout(timer);
  }, [loadProjects]);

  const openDrawer = useCallback(async (id) => {
    setDrawerLoading(true);
    try {
      const res = await projectsService.get(id);
      setDrawerProject(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load project.');
    } finally {
      setDrawerLoading(false);
    }
  }, []);

  useEffect(() => {
    const openId = searchParams.get('open');
    if (openId) {
      openDrawer(openId);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, openDrawer]);

  const handleToggleColumn = (key) => {
    setVisibleCols((prev) =>
      prev.includes(key) ? (prev.length > 1 ? prev.filter((k) => k !== key) : prev) : [...prev, key]
    );
  };

  const openCreateModal = () => {
    setEditingProject(null);
    projectForm.reset({
      name: '',
      account_id: '',
      deal_id: '',
      status: 'Planning',
      budget_hours: 20,
      start_date: new Date().toISOString().slice(0, 10),
      target_end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      description: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (proj) => {
    setEditingProject(proj);
    projectForm.reset({
      name: proj.name || '',
      account_id: proj.account_id || '',
      deal_id: proj.deal_id || '',
      status: proj.status || 'Planning',
      budget_hours: Number(proj.budget_hours || 0),
      start_date: proj.start_date ? String(proj.start_date).slice(0, 10) : '',
      target_end_date: proj.target_end_date ? String(proj.target_end_date).slice(0, 10) : '',
      description: proj.description || '',
    });
    setFormOpen(true);
  };

  const onProjectSubmit = async (values) => {
    setSaving(true);
    try {
      const payload = {
        ...values,
        account_id: values.account_id || null,
        deal_id: values.deal_id || null,
      };
      if (editingProject) {
        await projectsService.update(editingProject.id, payload);
        toast.success('Project updated.');
        if (drawerProject?.id === editingProject.id) openDrawer(editingProject.id);
      } else {
        await projectsService.create(payload);
        toast.success('Project created.');
      }
      setFormOpen(false);
      loadProjects();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save project.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await projectsService.remove(deleteTarget.id);
      toast.success('Project deleted.');
      if (drawerProject?.id === deleteTarget.id) setDrawerProject(null);
      setDeleteTarget(null);
      loadProjects();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  const openLogTimeModal = () => {
    timeForm.reset({
      task_id: '',
      description: '',
      started_at: toDatetimeLocal(Date.now() - 3600000),
      ended_at: toDatetimeLocal(Date.now()),
      is_billable: true,
      hourly_rate_rupees: 2500,
    });
    setTimeModalOpen(true);
  };

  const onTimeSubmit = async (values) => {
    if (!drawerProject) return;
    setSavingTime(true);
    try {
      await timeEntriesService.create({
        project_id: drawerProject.id,
        task_id: values.task_id || null,
        description: values.description || null,
        started_at: new Date(values.started_at).toISOString(),
        ended_at: new Date(values.ended_at).toISOString(),
        is_billable: Boolean(values.is_billable),
        hourly_rate_paise_snapshot: values.is_billable
          ? Math.round(Number(values.hourly_rate_rupees || 0) * 100)
          : 0,
      });
      toast.success('Time entry logged.');
      setTimeModalOpen(false);
      openDrawer(drawerProject.id);
      loadProjects();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to log time.');
    } finally {
      setSavingTime(false);
    }
  };

  const handleDeleteTimeEntry = async (entryId) => {
    try {
      await timeEntriesService.remove(entryId);
      toast.success('Time entry deleted.');
      if (drawerProject) openDrawer(drawerProject.id);
      loadProjects();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete time entry.');
    }
  };

  const handleAddMilestone = async (e) => {
    e.preventDefault();
    if (!drawerProject || !milestoneTitle.trim() || !milestoneDue) return;
    setAddingMilestone(true);
    try {
      await tasksService.create({
        title: milestoneTitle.trim(),
        due_date: new Date(`${milestoneDue}T17:00:00`).toISOString(),
        status: 'Pending',
        priority: 'High',
        project_id: drawerProject.id,
        is_milestone: true,
      });
      setMilestoneTitle('');
      setMilestoneDue('');
      toast.success('Milestone added.');
      openDrawer(drawerProject.id);
      loadProjects();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add milestone.');
    } finally {
      setAddingMilestone(false);
    }
  };

  const handleToggleProjectTask = async (task) => {
    const nextStatus = task.status === 'Completed' ? 'Pending' : 'Completed';
    try {
      await tasksService.update(task.id, {
        title: task.title,
        description: task.description || null,
        start_date: task.start_date ? String(task.start_date).slice(0, 10) : null,
        due_date: task.due_date,
        status: nextStatus,
        priority: task.priority,
        project_id: task.project_id,
        is_milestone: Boolean(task.is_milestone),
      });
      if (drawerProject) openDrawer(drawerProject.id);
      loadProjects();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update task.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projects & Time Tracking</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Track onboarding delivery, milestones, budget hours, and billable time entries.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          New Project
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setOffset(0);
              }}
              placeholder="Search projects or accounts..."
              className="h-9.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setOffset(0);
            }}
            className="h-9.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="">All Statuses</option>
            {PROJECT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <ColumnToggle
          columns={ALL_COLUMNS}
          visibleKeys={visibleCols}
          onToggle={handleToggleColumn}
        />
      </div>

      {/* Projects Table */}
      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={search || statusFilter ? 'No matching projects' : 'No projects yet'}
          description={
            search || statusFilter
              ? 'Adjust your filters to see other delivery projects.'
              : 'Create a project manually or move a deal to Won to auto-spawn onboarding.'
          }
          actionLabel={!search && !statusFilter ? 'Create Project' : undefined}
          onAction={!search && !statusFilter ? openCreateModal : undefined}
        />
      ) : (
        <div className="space-y-3">
          <div className="fp-card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  {visibleCols.includes('name') && <th className="px-4 py-3">Project</th>}
                  {visibleCols.includes('account_name') && <th className="px-4 py-3">Account</th>}
                  {visibleCols.includes('status') && <th className="px-4 py-3">Status</th>}
                  {visibleCols.includes('hours') && <th className="px-4 py-3">Hours</th>}
                  {visibleCols.includes('timeline') && <th className="px-4 py-3">Timeline</th>}
                  {visibleCols.includes('deal_title') && <th className="px-4 py-3">Deal</th>}
                  {visibleCols.includes('milestones') && <th className="px-4 py-3">Milestones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {projects.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => openDrawer(p.id)}
                    className="hover:bg-[var(--bg-subtle)]/70 cursor-pointer transition-colors"
                  >
                    {visibleCols.includes('name') && (
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        {p.name}
                      </td>
                    )}
                    {visibleCols.includes('account_name') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {p.account_name || '-'}
                      </td>
                    )}
                    {visibleCols.includes('status') && (
                      <td className="px-4 py-3">
                        <Badge tone={STATUS_TONE[p.status] || 'neutral'}>{p.status}</Badge>
                      </td>
                    )}
                    {visibleCols.includes('hours') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {formatMinutes(p.logged_minutes)} / {Number(p.budget_hours || 0)}h
                      </td>
                    )}
                    {visibleCols.includes('timeline') && (
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                        {formatDate(p.start_date)} to {formatDate(p.target_end_date)}
                      </td>
                    )}
                    {visibleCols.includes('deal_title') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {p.deal_title || '-'}
                      </td>
                    )}
                    {visibleCols.includes('milestones') && (
                      <td className="px-4 py-3">
                        <Badge tone="neutral">
                          {p.completed_milestone_count}/{p.milestone_count}
                        </Badge>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar pagination={pagination} onPageChange={setOffset} />
        </div>
      )}

      {/* Create / Edit Project Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingProject ? 'Edit Project' : 'New Project'}
        subtitle="Configure project scope, budget hours, and timeline."
      >
        <form onSubmit={projectForm.handleSubmit(onProjectSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Project Name *
            </label>
            <input
              type="text"
              {...projectForm.register('name')}
              placeholder="Apex Freight Onboarding"
              className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
            {projectForm.formState.errors.name && (
              <p className="mt-1 text-xs text-[var(--danger)]">
                {projectForm.formState.errors.name.message}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Account
              </label>
              <select
                {...projectForm.register('account_id')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">None</option>
                {accountOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Linked Deal
              </label>
              <select
                {...projectForm.register('deal_id')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">None</option>
                {dealOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Status
              </label>
              <select
                {...projectForm.register('status')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                {PROJECT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Budget Hours
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                {...projectForm.register('budget_hours')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Start Date *
              </label>
              <input
                type="date"
                {...projectForm.register('start_date')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Target End Date *
              </label>
              <input
                type="date"
                {...projectForm.register('target_end_date')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Description
            </label>
            <textarea
              rows={3}
              {...projectForm.register('description')}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingProject ? 'Save Changes' : 'Create Project'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Project Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Project"
        subtitle={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        maxWidth="max-w-md"
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete Project'}
          </Button>
        </div>
      </Modal>

      {/* Project Detail Drawer (Milestones + Time Tracking) */}
      <Drawer
        open={Boolean(drawerProject) || drawerLoading}
        onClose={() => setDrawerProject(null)}
        title={drawerProject?.name || 'Loading Project...'}
        subtitle={
          drawerProject
            ? `${drawerProject.account_name || 'No Account'} | ${formatDate(
                drawerProject.start_date
              )} to ${formatDate(drawerProject.target_end_date)}`
            : ''
        }
        width="max-w-2xl"
      >
        {drawerLoading || !drawerProject ? (
          <TableSkeleton rows={4} cols={2} />
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge tone={STATUS_TONE[drawerProject.status] || 'neutral'}>
                  {drawerProject.status}
                </Badge>
                {drawerProject.deal_title && (
                  <Badge tone="neutral">Deal: {drawerProject.deal_title}</Badge>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => openEditModal(drawerProject)}>
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button variant="danger" size="sm" onClick={() => setDeleteTarget(drawerProject)}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            </div>

            {/* Hours & Billable INR Summary */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="fp-card p-3.5">
                <p className="text-xs text-[var(--text-muted)]">Logged / Budget</p>
                <p className="mt-1 text-base font-bold">
                  {formatMinutes(drawerProject.hours_summary?.total_minutes)} /{' '}
                  {Number(drawerProject.budget_hours || 0)}h
                </p>
              </div>
              <div className="fp-card p-3.5">
                <p className="text-xs text-[var(--text-muted)]">Billable Hours</p>
                <p className="mt-1 text-base font-bold text-[var(--accent)]">
                  {formatMinutes(drawerProject.hours_summary?.billable_minutes)}
                </p>
              </div>
              <div className="fp-card p-3.5">
                <p className="text-xs text-[var(--text-muted)]">Billable Value</p>
                <p className="mt-1 text-base font-bold text-[var(--success)]">
                  {formatINR(drawerProject.hours_summary?.billable_paise || 0)}
                </p>
              </div>
            </div>

            {/* Milestones & Project Tasks */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Flag className="h-4 w-4 text-[var(--accent)]" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Milestones & Tasks
                </h3>
              </div>

              {drawerProject.tasks?.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No project tasks yet.</p>
              ) : (
                <div className="fp-card divide-y divide-[var(--border-subtle)]">
                  {drawerProject.tasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleToggleProjectTask(t)}
                          className="text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          {t.status === 'Completed' ? (
                            <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </button>
                        <span
                          className={`truncate ${
                            t.status === 'Completed' ? 'line-through text-[var(--text-muted)]' : ''
                          }`}
                        >
                          {t.title}
                        </span>
                        {t.is_milestone && <Badge tone="sky">Milestone</Badge>}
                        {t.is_overdue && <Badge tone="danger">Overdue</Badge>}
                      </div>
                      <span className="text-xs text-[var(--text-muted)] shrink-0">
                        {formatDate(t.due_date)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddMilestone} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={milestoneTitle}
                  onChange={(e) => setMilestoneTitle(e.target.value)}
                  placeholder="New milestone title..."
                  className="h-9 flex-1 min-w-[160px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs focus:border-[var(--accent)] focus:outline-none"
                />
                <input
                  type="date"
                  value={milestoneDue}
                  onChange={(e) => setMilestoneDue(e.target.value)}
                  className="h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs focus:border-[var(--accent)] focus:outline-none"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  disabled={!milestoneTitle.trim() || !milestoneDue || addingMilestone}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Milestone
                </Button>
              </form>
            </div>

            {/* Time Entries */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[var(--accent)]" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Time Entries
                  </h3>
                </div>
                <Button size="sm" onClick={openLogTimeModal}>
                  <Plus className="h-3.5 w-3.5" />
                  Log Time
                </Button>
              </div>

              {drawerProject.time_entries?.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No time entries logged yet.</p>
              ) : (
                <div className="fp-card divide-y divide-[var(--border-subtle)]">
                  {drawerProject.time_entries.map((te) => {
                    const totalPaise = te.is_billable
                      ? Math.round(
                          (Number(te.duration_minutes || 0) / 60) *
                            Number(te.hourly_rate_paise_snapshot || 0)
                        )
                      : 0;
                    return (
                      <div
                        key={te.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-sm text-[var(--text-primary)]">
                              {te.description || te.task_title || 'Work session'}
                            </span>
                            {te.is_billable ? (
                              <Badge tone="sky">Billable</Badge>
                            ) : (
                              <Badge tone="neutral">Non-billable</Badge>
                            )}
                          </div>
                          <p className="text-[var(--text-muted)]">
                            {formatDateTime(te.started_at)} ({formatMinutes(te.duration_minutes)})
                            {te.is_billable
                              ? ` @ ${formatINR(te.hourly_rate_paise_snapshot)}/hr`
                              : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-[var(--text-primary)]">
                            {te.is_billable ? formatINR(totalPaise) : '-'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteTimeEntry(te.id)}
                            aria-label="Delete time entry"
                            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Log Time Modal */}
      <Modal
        open={timeModalOpen}
        onClose={() => setTimeModalOpen(false)}
        title="Log Time Entry"
        subtitle="Duration is calculated automatically on the server from start and end timestamps."
      >
        <form onSubmit={timeForm.handleSubmit(onTimeSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Task (Optional)
            </label>
            <select
              {...timeForm.register('task_id')}
              className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="">General Project Work</option>
              {(drawerProject?.tasks || []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Start Time *
              </label>
              <input
                type="datetime-local"
                {...timeForm.register('started_at')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                End Time *
              </label>
              <input
                type="datetime-local"
                {...timeForm.register('ended_at')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 items-center">
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                {...timeForm.register('is_billable')}
                className="rounded border-[var(--border-strong)] accent-[var(--accent)]"
              />
              Billable Time
            </label>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Hourly Rate (INR)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                {...timeForm.register('hourly_rate_rupees')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Description
            </label>
            <input
              type="text"
              {...timeForm.register('description')}
              placeholder="GPS hardware provisioning and dispatch training"
              className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setTimeModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingTime}>
              {savingTime ? 'Logging...' : 'Log Time'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
