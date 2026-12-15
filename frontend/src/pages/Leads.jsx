import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowRightCircle,
  ArrowUpDown,
  Download,
  ExternalLink,
  LayoutGrid,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Table2,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { LEAD_SOURCES, PIPELINE_STAGES, PRIORITY_LEVELS } from '../lib/constants';
import { formatDate, formatINR } from '../lib/format';
import { leadsService } from '../lib/services';
import { AiEmailComposer } from '../components/ai/AiEmailComposer';
import { AiSummaryPanel } from '../components/ai/AiSummaryPanel';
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

const leadFormSchema = z.object({
  name: z.string().trim().min(1, 'Lead name is required').max(120),
  email: z.string().trim().email('Enter a valid email address').max(255),
  phone: z.string().trim().max(40).optional().nullable(),
  company: z.string().trim().min(1, 'Company name is required').max(150),
  source: z.string().min(1).default('Website'),
  status: z.enum(PIPELINE_STAGES).default('New'),
  priority: z.enum(PRIORITY_LEVELS).default('Medium'),
  value_rupees: z.coerce.number().min(0, 'Value cannot be negative').default(0),
  bant_budget: z.string().trim().max(300).optional(),
  bant_authority: z.string().trim().max(300).optional(),
  bant_need: z.string().trim().max(500).optional(),
  bant_timeline: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(5000).optional().nullable(),
});

const STATUS_TONE = {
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

const ALL_COLUMNS = [
  { key: 'select', label: 'Select' },
  { key: 'name', label: 'Lead' },
  { key: 'company', label: 'Company' },
  { key: 'status', label: 'Status' },
  { key: 'priority', label: 'Priority' },
  { key: 'value_paise', label: 'Value (INR)' },
  { key: 'source', label: 'Source' },
  { key: 'phone', label: 'Phone' },
  { key: 'created_at', label: 'Created' },
];

const DEFAULT_VISIBLE_KEYS = ['select', 'name', 'company', 'status', 'priority', 'value_paise'];

export default function Leads() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [leads, setLeads] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, limit: 25, offset: 0 });
  const [kpis, setKpis] = useState({
    total_leads: 0,
    open_leads_value_paise: 0,
    converted_won_value_paise: 0,
    avg_lead_value_paise: 0,
  });
  const [stageCounts, setStageCounts] = useState({
    New: 0,
    Qualified: 0,
    Proposal: 0,
    Won: 0,
    Lost: 0,
  });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [offset, setOffset] = useState(0);
  const [viewMode, setViewMode] = useState('table');
  const [visibleCols, setVisibleCols] = useState(DEFAULT_VISIBLE_KEYS);
  const [loading, setLoading] = useState(true);

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [drawerLead, setDrawerLead] = useState(null);
  const [converting, setConverting] = useState(false);

  const form = useForm({
    resolver: zodResolver(leadFormSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      company: '',
      source: 'Website',
      status: 'New',
      priority: 'Medium',
      value_rupees: 50000,
      bant_budget: '',
      bant_authority: '',
      bant_need: '',
      bant_timeline: '',
      notes: '',
    },
  });

  const buildFilterParams = useCallback(
    (includePagination = true) => ({
      search: search.trim() || undefined,
      status: statusFilter || undefined,
      priority: priorityFilter || undefined,
      source: sourceFilter || undefined,
      sortBy,
      sortDir,
      ...(includePagination ? { limit: 25, offset } : {}),
    }),
    [search, statusFilter, priorityFilter, sourceFilter, sortBy, sortDir, offset]
  );

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const res = await leadsService.list(buildFilterParams(true));
      setLeads(res.data || []);
      setPagination(res.pagination || { total: 0, limit: 25, offset: 0 });
      setKpis(
        res.kpis || {
          total_leads: 0,
          open_leads_value_paise: 0,
          converted_won_value_paise: 0,
          avg_lead_value_paise: 0,
        }
      );
      setStageCounts(
        res.stageCounts || { New: 0, Qualified: 0, Proposal: 0, Won: 0, Lost: 0 }
      );
      setSelectedIds([]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load leads.');
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams]);

  useEffect(() => {
    const timer = setTimeout(loadLeads, 200);
    return () => clearTimeout(timer);
  }, [loadLeads]);

  useEffect(() => {
    const openId = searchParams.get('open');
    if (openId) {
      leadsService
        .get(openId)
        .then((res) => setDrawerLead(res.data))
        .catch(() => toast.error('Lead not found.'));
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleToggleColumn = (key) => {
    setVisibleCols((prev) =>
      prev.includes(key) ? (prev.length > 1 ? prev.filter((k) => k !== key) : prev) : [...prev, key]
    );
  };

  const handleHeaderSort = (column) => {
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDir('desc');
    }
    setOffset(0);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === leads.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(leads.map((l) => l.id));
    }
  };

  const toggleSelectOne = (e, id) => {
    e.stopPropagation();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await leadsService.bulkRemove(selectedIds);
      toast.success(`Deleted ${res.deletedCount} lead(s).`);
      if (drawerLead && selectedIds.includes(drawerLead.id)) {
        setDrawerLead(null);
      }
      loadLeads();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Bulk delete failed.');
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const blob = await leadsService.exportCsv(buildFilterParams(false));
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'fleetpulse-leads.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Filtered leads exported to CSV.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'CSV export failed.');
    }
  };

  const openCreateModal = () => {
    setEditingLead(null);
    form.reset({
      name: '',
      email: '',
      phone: '',
      company: '',
      source: 'Website',
      status: 'New',
      priority: 'Medium',
      value_rupees: 50000,
      bant_budget: '',
      bant_authority: '',
      bant_need: '',
      bant_timeline: '',
      notes: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (lead) => {
    const bant = lead.bant_notes || {};
    setEditingLead(lead);
    form.reset({
      name: lead.name || '',
      email: lead.email || '',
      phone: lead.phone || '',
      company: lead.company || '',
      source: lead.source || 'Website',
      status: lead.status || 'New',
      priority: lead.priority || 'Medium',
      value_rupees: Math.round(Number(lead.value_paise || 0) / 100),
      bant_budget: bant.budget || '',
      bant_authority: bant.authority || '',
      bant_need: bant.need || '',
      bant_timeline: bant.timeline || '',
      notes: lead.notes || '',
    });
    setFormOpen(true);
  };

  const onSubmit = async (values) => {
    setSaving(true);
    try {
      const payload = {
        name: values.name,
        email: values.email,
        phone: values.phone || null,
        company: values.company,
        source: values.source,
        status: values.status,
        priority: values.priority,
        // Convert Rupees input into integer paise before storing in PostgreSQL BIGINT.
        value_paise: Math.round(Number(values.value_rupees || 0) * 100),
        bant_notes: {
          ...(values.bant_budget ? { budget: values.bant_budget } : {}),
          ...(values.bant_authority ? { authority: values.bant_authority } : {}),
          ...(values.bant_need ? { need: values.bant_need } : {}),
          ...(values.bant_timeline ? { timeline: values.bant_timeline } : {}),
        },
        notes: values.notes || null,
      };

      if (editingLead) {
        const res = await leadsService.update(editingLead.id, payload);
        toast.success('Lead updated.');
        if (drawerLead?.id === editingLead.id) {
          setDrawerLead(res.data);
        }
      } else {
        await leadsService.create(payload);
        toast.success('Lead created.');
      }
      setFormOpen(false);
      loadLeads();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save lead.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await leadsService.remove(deleteTarget.id);
      toast.success('Lead deleted.');
      if (drawerLead?.id === deleteTarget.id) {
        setDrawerLead(null);
      }
      setDeleteTarget(null);
      loadLeads();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete lead.');
    } finally {
      setDeleting(false);
    }
  };

  const handleConvertLead = async (leadId) => {
    setConverting(true);
    try {
      const res = await leadsService.convert(leadId);
      const { lead, deal } = res.data;
      setDrawerLead(lead);
      toast.success(`Converted! Deal "${deal.title}" created in Qualified stage.`);
      loadLeads();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to convert lead.');
    } finally {
      setConverting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Leads</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Track inbound fleet prospects, BANT qualification, and stage readiness.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            New Lead
          </Button>
        </div>
      </div>

      {/* 4 KPI Tiles strictly from leads */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Total Leads</p>
          <p className="mt-1 text-2xl font-bold">{kpis.total_leads}</p>
        </div>
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Open Leads Value</p>
          <p className="mt-1 text-2xl font-bold text-[var(--accent)]">
            {formatINR(kpis.open_leads_value_paise)}
          </p>
        </div>
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Converted / Won Value</p>
          <p className="mt-1 text-2xl font-bold text-[var(--success)]">
            {formatINR(kpis.converted_won_value_paise)}
          </p>
        </div>
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Avg Lead Value</p>
          <p className="mt-1 text-2xl font-bold">{formatINR(kpis.avg_lead_value_paise)}</p>
        </div>
      </div>

      {/* Stage Quick-Filter Chips with live counts */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('');
            setOffset(0);
          }}
          className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            !statusFilter
              ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
              : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          All ({kpis.total_leads})
        </button>
        {PIPELINE_STAGES.map((stage) => (
          <button
            key={stage}
            type="button"
            onClick={() => {
              setStatusFilter((prev) => (prev === stage ? '' : stage));
              setOffset(0);
            }}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              statusFilter === stage
                ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {stage} ({stageCounts[stage] || 0})
          </button>
        ))}
      </div>

      {/* Filters, Sort, Bulk Actions & View Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setOffset(0);
              }}
              placeholder="Search leads, emails, companies..."
              className="h-9.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setOffset(0);
            }}
            className="h-9.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="">All Priorities</option>
            {PRIORITY_LEVELS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setOffset(0);
            }}
            className="h-9.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="">All Sources</option>
            {LEAD_SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort leads"
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [col, dir] = e.target.value.split(':');
              setSortBy(col);
              setSortDir(dir);
              setOffset(0);
            }}
            className="h-9.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="created_at:desc">Newest First</option>
            <option value="updated_at:desc">Recently Updated</option>
            <option value="value_paise:desc">Highest Value</option>
            <option value="value_paise:asc">Lowest Value</option>
            <option value="name:asc">Name (A-Z)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <Button
              variant="danger"
              size="sm"
              onClick={handleBulkDelete}
              disabled={bulkDeleting}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {bulkDeleting ? 'Deleting...' : `Delete Selected (${selectedIds.length})`}
            </Button>
          )}
          {viewMode === 'table' && (
            <ColumnToggle
              columns={ALL_COLUMNS}
              visibleKeys={visibleCols}
              onToggle={handleToggleColumn}
            />
          )}
          <div className="inline-flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              className={`rounded-md p-1.5 cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <Table2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('card')}
              aria-label="Card view"
              className={`rounded-md p-1.5 cursor-pointer ${
                viewMode === 'card'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Leads List */}
      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : leads.length === 0 ? (
        <EmptyState
          icon={Users}
          title={
            search || statusFilter || priorityFilter || sourceFilter
              ? 'No matching leads'
              : 'No leads yet'
          }
          description={
            search || statusFilter || priorityFilter || sourceFilter
              ? 'Adjust your filters or search query to see leads.'
              : 'Add your first inbound prospect to begin BANT qualification.'
          }
          actionLabel={
            !search && !statusFilter && !priorityFilter && !sourceFilter
              ? 'Create Lead'
              : undefined
          }
          onAction={
            !search && !statusFilter && !priorityFilter && !sourceFilter
              ? openCreateModal
              : undefined
          }
        />
      ) : viewMode === 'table' ? (
        <div className="space-y-3">
          <div className="fp-card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  {visibleCols.includes('select') && (
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Select all leads on page"
                        checked={leads.length > 0 && selectedIds.length === leads.length}
                        onChange={toggleSelectAll}
                        className="rounded border-[var(--border-strong)] accent-[var(--accent)]"
                      />
                    </th>
                  )}
                  {visibleCols.includes('name') && (
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('name')}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]"
                      >
                        Lead <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  )}
                  {visibleCols.includes('company') && (
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('company')}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]"
                      >
                        Company <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  )}
                  {visibleCols.includes('status') && (
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('status')}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]"
                      >
                        Status <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  )}
                  {visibleCols.includes('priority') && (
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('priority')}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]"
                      >
                        Priority <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  )}
                  {visibleCols.includes('value_paise') && (
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('value_paise')}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]"
                      >
                        Value <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  )}
                  {visibleCols.includes('source') && <th className="px-4 py-3">Source</th>}
                  {visibleCols.includes('phone') && <th className="px-4 py-3">Phone</th>}
                  {visibleCols.includes('created_at') && (
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('created_at')}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]"
                      >
                        Created <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {leads.map((lead) => (
                  <tr
                    key={lead.id}
                    onClick={() => setDrawerLead(lead)}
                    className="hover:bg-[var(--bg-subtle)]/70 cursor-pointer transition-colors"
                  >
                    {visibleCols.includes('select') && (
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${lead.name}`}
                          checked={selectedIds.includes(lead.id)}
                          onChange={(e) => toggleSelectOne(e, lead.id)}
                          className="rounded border-[var(--border-strong)] accent-[var(--accent)]"
                        />
                      </td>
                    )}
                    {visibleCols.includes('name') && (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div>
                            <p className="font-medium text-[var(--text-primary)]">{lead.name}</p>
                            <p className="text-xs text-[var(--text-muted)]">{lead.email}</p>
                          </div>
                          {lead.is_converted && <Badge tone="success">Converted</Badge>}
                        </div>
                      </td>
                    )}
                    {visibleCols.includes('company') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{lead.company}</td>
                    )}
                    {visibleCols.includes('status') && (
                      <td className="px-4 py-3">
                        <Badge tone={STATUS_TONE[lead.status] || 'neutral'}>{lead.status}</Badge>
                      </td>
                    )}
                    {visibleCols.includes('priority') && (
                      <td className="px-4 py-3">
                        <Badge tone={PRIORITY_TONE[lead.priority] || 'neutral'}>
                          {lead.priority}
                        </Badge>
                      </td>
                    )}
                    {visibleCols.includes('value_paise') && (
                      <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                        {formatINR(lead.value_paise)}
                      </td>
                    )}
                    {visibleCols.includes('source') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{lead.source}</td>
                    )}
                    {visibleCols.includes('phone') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {lead.phone || '-'}
                      </td>
                    )}
                    {visibleCols.includes('created_at') && (
                      <td className="px-4 py-3 text-[var(--text-muted)]">
                        {formatDate(lead.created_at)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar pagination={pagination} onPageChange={setOffset} />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {leads.map((lead) => (
              <div
                key={lead.id}
                onClick={() => setDrawerLead(lead)}
                className="fp-card p-4 space-y-3 hover:border-[var(--accent)] cursor-pointer transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[var(--text-primary)]">{lead.name}</p>
                    <p className="truncate text-xs text-[var(--text-muted)]">{lead.company}</p>
                  </div>
                  <Badge tone={STATUS_TONE[lead.status] || 'neutral'}>{lead.status}</Badge>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold text-[var(--text-primary)]">
                    {formatINR(lead.value_paise)}
                  </span>
                  <Badge tone={PRIORITY_TONE[lead.priority] || 'neutral'}>{lead.priority}</Badge>
                </div>

                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>{lead.source}</span>
                  <span>{lead.is_converted ? 'Converted' : formatDate(lead.created_at)}</span>
                </div>
              </div>
            ))}
          </div>
          <PaginationBar pagination={pagination} onPageChange={setOffset} />
        </div>
      )}

      {/* Create / Edit Lead Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingLead ? 'Edit Lead' : 'New Lead'}
        subtitle="Capture prospect details, INR value, and BANT qualification."
        maxWidth="max-w-xl"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Full Name *
              </label>
              <input
                type="text"
                {...form.register('name')}
                placeholder="Jordan Hayes"
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
              {form.formState.errors.name && (
                <p className="mt-1 text-xs text-[var(--danger)]">
                  {form.formState.errors.name.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                {...form.register('email')}
                placeholder="jordan@atlastrucking.in"
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
              {form.formState.errors.email && (
                <p className="mt-1 text-xs text-[var(--danger)]">
                  {form.formState.errors.email.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Company *
              </label>
              <input
                type="text"
                {...form.register('company')}
                placeholder="Atlas Trucking Co"
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
              {form.formState.errors.company && (
                <p className="mt-1 text-xs text-[var(--danger)]">
                  {form.formState.errors.company.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Phone
              </label>
              <input
                type="text"
                {...form.register('phone')}
                placeholder="+91-98111-22334"
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Status
              </label>
              <select
                {...form.register('status')}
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

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              BANT Qualification
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                {...form.register('bant_budget')}
                placeholder="Budget (e.g. ₹1,50,000/mo approved)"
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs focus:border-[var(--accent)] focus:outline-none"
              />
              <input
                type="text"
                {...form.register('bant_authority')}
                placeholder="Authority (e.g. VP Operations)"
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs focus:border-[var(--accent)] focus:outline-none"
              />
              <input
                type="text"
                {...form.register('bant_need')}
                placeholder="Need (e.g. GPS + fuel alerts)"
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs focus:border-[var(--accent)] focus:outline-none"
              />
              <input
                type="text"
                {...form.register('bant_timeline')}
                placeholder="Timeline (e.g. 30 days)"
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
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
              {saving ? 'Saving...' : editingLead ? 'Save Changes' : 'Create Lead'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Lead"
        subtitle={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        maxWidth="max-w-md"
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete Lead'}
          </Button>
        </div>
      </Modal>

      {/* Lead Detail Drawer */}
      <Drawer
        open={Boolean(drawerLead)}
        onClose={() => setDrawerLead(null)}
        title={drawerLead?.name || ''}
        subtitle={drawerLead ? `${drawerLead.company} (${drawerLead.source})` : ''}
      >
        {drawerLead && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={STATUS_TONE[drawerLead.status] || 'neutral'}>
                  {drawerLead.status}
                </Badge>
                <Badge tone={PRIORITY_TONE[drawerLead.priority] || 'neutral'}>
                  {drawerLead.priority}
                </Badge>
                {drawerLead.is_converted && <Badge tone="success">Converted</Badge>}
              </div>

              <div className="flex items-center gap-2">
                {!drawerLead.is_converted ? (
                  <Button
                    size="sm"
                    onClick={() => handleConvertLead(drawerLead.id)}
                    disabled={converting}
                  >
                    <ArrowRightCircle className="h-3.5 w-3.5" />
                    {converting ? 'Converting...' : 'Convert to Deal'}
                  </Button>
                ) : (
                  drawerLead.converted_deal_id && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/pipeline?open=${drawerLead.converted_deal_id}`)}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Deal
                    </Button>
                  )
                )}
                <Button variant="outline" size="sm" onClick={() => openEditModal(drawerLead)}>
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button variant="danger" size="sm" onClick={() => setDeleteTarget(drawerLead)}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            </div>

            <div className="fp-card p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Estimated Value</p>
                <p className="text-2xl font-bold text-[var(--accent)]">
                  {formatINR(drawerLead.value_paise)}
                </p>
              </div>
              <div className="flex gap-2">
                <a
                  href={`mailto:${drawerLead.email}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                >
                  <Mail className="h-3.5 w-3.5" /> Email
                </a>
                {drawerLead.phone && (
                  <a
                    href={`tel:${drawerLead.phone}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call
                  </a>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 text-sm">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Email</p>
                <p className="font-medium truncate">{drawerLead.email}</p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Phone</p>
                <p className="font-medium">{drawerLead.phone || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">MQL Date</p>
                <p className="font-medium">{formatDate(drawerLead.mql_at)}</p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">SQL Date</p>
                <p className="font-medium">{formatDate(drawerLead.sql_at)}</p>
              </div>
            </div>

            {/* BANT Breakdown */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                BANT Notes
              </h3>
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] p-4 text-xs">
                <div>
                  <p className="text-[var(--text-muted)]">Budget</p>
                  <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                    {drawerLead.bant_notes?.budget || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">Authority</p>
                  <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                    {drawerLead.bant_notes?.authority || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">Need</p>
                  <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                    {drawerLead.bant_notes?.need || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">Timeline</p>
                  <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                    {drawerLead.bant_notes?.timeline || '-'}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Notes
              </h3>
              <p className="rounded-xl border border-[var(--border-subtle)] p-3.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                {drawerLead.notes || 'No notes recorded.'}
              </p>
            </div>

            {/* Gemini AI Summary & Risk Score */}
            <AiSummaryPanel
              entityType="lead"
              record={drawerLead}
              onUpdated={(updated) => {
                setDrawerLead(updated);
                setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
              }}
            />

            {/* Gemini AI Email Composer */}
            <AiEmailComposer leadId={drawerLead.id} />
          </div>
        )}
      </Drawer>
    </div>
  );
}
