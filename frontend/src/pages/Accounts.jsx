import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Briefcase,
  Building2,
  ExternalLink,
  FolderKanban,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { accountsService } from '../lib/services';
import { formatDate, formatINR } from '../lib/format';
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

const accountFormSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required').max(150),
  parent_account_id: z.string().optional().nullable(),
  domain: z.string().trim().max(150).optional().nullable(),
  industry: z.string().trim().max(100).optional().nullable(),
  employee_count: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(0, 'Must be 0 or greater').nullable()
  ),
  website: z.string().trim().max(500).optional().nullable(),
});

const ALL_COLUMNS = [
  { key: 'name', label: 'Account Name' },
  { key: 'industry', label: 'Industry' },
  { key: 'parent_account_name', label: 'Parent Account' },
  { key: 'contacts_count', label: 'Contacts' },
  { key: 'employee_count', label: 'Employees' },
  { key: 'domain', label: 'Domain' },
  { key: 'website', label: 'Website' },
  { key: 'created_at', label: 'Created' },
];

const DEFAULT_VISIBLE_KEYS = [
  'name',
  'industry',
  'parent_account_name',
  'contacts_count',
  'employee_count',
];

const DRAWER_TABS = [
  { key: 'contacts', label: 'Contacts', icon: Users },
  { key: 'deals', label: 'Deals', icon: Briefcase },
  { key: 'projects', label: 'Projects', icon: FolderKanban },
];

export default function Accounts() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [accounts, setAccounts] = useState([]);
  const [accountOptions, setAccountOptions] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, limit: 25, offset: 0 });
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [visibleCols, setVisibleCols] = useState(DEFAULT_VISIBLE_KEYS);

  const [formOpen, setFormOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [drawerAccount, setDrawerAccount] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('contacts');

  const form = useForm({
    resolver: zodResolver(accountFormSchema),
    defaultValues: {
      name: '',
      parent_account_id: '',
      domain: '',
      industry: '',
      employee_count: '',
      website: '',
    },
  });

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, optRes] = await Promise.all([
        accountsService.list({ search: search.trim() || undefined, limit: 25, offset }),
        accountsService.options(),
      ]);
      setAccounts(listRes.data || []);
      setPagination(listRes.pagination || { total: 0, limit: 25, offset: 0 });
      setAccountOptions(optRes.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load accounts.');
    } finally {
      setLoading(false);
    }
  }, [search, offset]);

  useEffect(() => {
    const timer = setTimeout(loadAccounts, 200);
    return () => clearTimeout(timer);
  }, [loadAccounts]);

  const openDrawer = useCallback(async (id) => {
    setDrawerLoading(true);
    setActiveTab('contacts');
    try {
      const res = await accountsService.get(id);
      setDrawerAccount(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load account details.');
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
    setEditingAccount(null);
    form.reset({
      name: '',
      parent_account_id: '',
      domain: '',
      industry: '',
      employee_count: '',
      website: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (acc) => {
    setEditingAccount(acc);
    form.reset({
      name: acc.name || '',
      parent_account_id: acc.parent_account_id || '',
      domain: acc.domain || '',
      industry: acc.industry || '',
      employee_count: acc.employee_count ?? '',
      website: acc.website || '',
    });
    setFormOpen(true);
  };

  const onSubmit = async (values) => {
    setSaving(true);
    try {
      const payload = {
        ...values,
        parent_account_id: values.parent_account_id || null,
      };
      if (editingAccount) {
        await accountsService.update(editingAccount.id, payload);
        toast.success('Account updated.');
        if (drawerAccount?.id === editingAccount.id) {
          openDrawer(editingAccount.id);
        }
      } else {
        await accountsService.create(payload);
        toast.success('Account created.');
      }
      setFormOpen(false);
      loadAccounts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save account.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await accountsService.remove(deleteTarget.id);
      toast.success('Account deleted.');
      if (drawerAccount?.id === deleteTarget.id) {
        setDrawerAccount(null);
      }
      setDeleteTarget(null);
      loadAccounts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete account.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Accounts</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Manage B2B customer companies, parent-child hierarchies, and linked records.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          New Account
        </Button>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setOffset(0);
            }}
            placeholder="Search accounts by name, domain, industry..."
            className="h-9.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
        <ColumnToggle
          columns={ALL_COLUMNS}
          visibleKeys={visibleCols}
          onToggle={handleToggleColumn}
        />
      </div>

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={search ? 'No matching accounts' : 'No accounts yet'}
          description={
            search
              ? 'Try adjusting your search query.'
              : 'Create your first B2B company account to link contacts and pipeline deals.'
          }
          actionLabel={!search ? 'Create Account' : undefined}
          onAction={!search ? openCreateModal : undefined}
        />
      ) : (
        <div className="space-y-3">
          <div className="fp-card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  {visibleCols.includes('name') && <th className="px-4 py-3">Account</th>}
                  {visibleCols.includes('industry') && <th className="px-4 py-3">Industry</th>}
                  {visibleCols.includes('parent_account_name') && (
                    <th className="px-4 py-3">Parent Account</th>
                  )}
                  {visibleCols.includes('contacts_count') && (
                    <th className="px-4 py-3">Contacts</th>
                  )}
                  {visibleCols.includes('employee_count') && (
                    <th className="px-4 py-3">Employees</th>
                  )}
                  {visibleCols.includes('domain') && <th className="px-4 py-3">Domain</th>}
                  {visibleCols.includes('website') && <th className="px-4 py-3">Website</th>}
                  {visibleCols.includes('created_at') && <th className="px-4 py-3">Created</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {accounts.map((acc) => (
                  <tr
                    key={acc.id}
                    onClick={() => openDrawer(acc.id)}
                    className="hover:bg-[var(--bg-subtle)]/70 cursor-pointer transition-colors"
                  >
                    {visibleCols.includes('name') && (
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        {acc.name}
                      </td>
                    )}
                    {visibleCols.includes('industry') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {acc.industry || '-'}
                      </td>
                    )}
                    {visibleCols.includes('parent_account_name') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {acc.parent_account_name ? (
                          <Badge tone="neutral">{acc.parent_account_name}</Badge>
                        ) : (
                          '-'
                        )}
                      </td>
                    )}
                    {visibleCols.includes('contacts_count') && (
                      <td className="px-4 py-3">
                        <Badge tone="sky">{acc.contacts_count ?? 0}</Badge>
                      </td>
                    )}
                    {visibleCols.includes('employee_count') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {acc.employee_count ?? '-'}
                      </td>
                    )}
                    {visibleCols.includes('domain') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {acc.domain || '-'}
                      </td>
                    )}
                    {visibleCols.includes('website') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {acc.website || '-'}
                      </td>
                    )}
                    {visibleCols.includes('created_at') && (
                      <td className="px-4 py-3 text-[var(--text-muted)]">
                        {formatDate(acc.created_at)}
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

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingAccount ? 'Edit Account' : 'New Account'}
        subtitle="Store company profile details and optional parent-child hierarchy."
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Account Name *
            </label>
            <input
              type="text"
              {...form.register('name')}
              placeholder="Apex Freight Systems"
              className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
            {form.formState.errors.name && (
              <p className="mt-1 text-xs text-[var(--danger)]">
                {form.formState.errors.name.message}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Parent Account
              </label>
              <select
                {...form.register('parent_account_id')}
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">None (Top-Level)</option>
                {accountOptions
                  .filter((opt) => opt.id !== editingAccount?.id)
                  .map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Industry
              </label>
              <input
                type="text"
                {...form.register('industry')}
                placeholder="Logistics"
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Domain
              </label>
              <input
                type="text"
                {...form.register('domain')}
                placeholder="apexfreight.in"
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Employee Count
              </label>
              <input
                type="number"
                min="0"
                {...form.register('employee_count')}
                placeholder="250"
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
              {form.formState.errors.employee_count && (
                <p className="mt-1 text-xs text-[var(--danger)]">
                  {form.formState.errors.employee_count.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Website URL
            </label>
            <input
              type="text"
              {...form.register('website')}
              placeholder="https://apexfreight.in"
              className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingAccount ? 'Save Changes' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Account"
        subtitle={`Are you sure you want to delete "${deleteTarget?.name}"? Linked contacts will remain unlinked.`}
        maxWidth="max-w-md"
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete Account'}
          </Button>
        </div>
      </Modal>

      {/* Account Detail Drawer */}
      <Drawer
        open={Boolean(drawerAccount) || drawerLoading}
        onClose={() => setDrawerAccount(null)}
        title={drawerAccount?.name || 'Loading Account...'}
        subtitle={drawerAccount?.industry || drawerAccount?.domain || 'Account Details'}
        width="max-w-2xl"
      >
        {drawerLoading || !drawerAccount ? (
          <TableSkeleton rows={4} cols={2} />
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {drawerAccount.parent_account_name && (
                  <button
                    type="button"
                    onClick={() => openDrawer(drawerAccount.parent_account_id)}
                    className="cursor-pointer"
                  >
                    <Badge tone="sky">Parent: {drawerAccount.parent_account_name}</Badge>
                  </button>
                )}
                {drawerAccount.employee_count !== null &&
                  drawerAccount.employee_count !== undefined && (
                    <Badge tone="neutral">{drawerAccount.employee_count} employees</Badge>
                  )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openEditModal(drawerAccount)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setDeleteTarget(drawerAccount)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 text-sm">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Domain</p>
                <p className="font-medium">{drawerAccount.domain || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Website</p>
                {drawerAccount.website ? (
                  <a
                    href={drawerAccount.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                  >
                    Visit <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <p className="font-medium">-</p>
                )}
              </div>
            </div>

            {drawerAccount.child_accounts?.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Child / Subsidiary Accounts
                </h3>
                <div className="flex flex-wrap gap-2">
                  {drawerAccount.child_accounts.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => openDrawer(child.id)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--accent)] cursor-pointer"
                    >
                      {child.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Tab Navigation */}
            <div className="border-b border-[var(--border-subtle)] flex gap-1 overflow-x-auto">
              {DRAWER_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium whitespace-nowrap cursor-pointer ${active
                        ? 'border-[var(--accent)] text-[var(--accent)]'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                    {tab.key === 'contacts' && (
                      <span className="ml-0.5 rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.2 text-[10px]">
                        {drawerAccount.contacts?.length || 0}
                      </span>
                    )}
                    {tab.key === 'deals' && (
                      <span className="ml-0.5 rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.2 text-[10px]">
                        {drawerAccount.deals?.length || 0}
                      </span>
                    )}
                    {tab.key === 'projects' && (
                      <span className="ml-0.5 rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.2 text-[10px]">
                        {drawerAccount.projects?.length || 0}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            {activeTab === 'contacts' && (
              <div className="space-y-2">
                {drawerAccount.contacts?.length === 0 ? (
                  <EmptyState
                    icon={Users}
                    title="No contacts linked yet"
                    description="Link contacts to this account from the Contacts directory."
                  />
                ) : (
                  drawerAccount.contacts.map((c) => (
                    <div
                      key={c.id}
                      className="fp-card flex flex-wrap items-center justify-between gap-3 p-3.5"
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          {c.favorite && (
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          )}
                          <p className="font-medium text-sm">{c.name}</p>
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">{c.title || 'Contact'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={`mailto:${c.email}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs hover:bg-[var(--bg-subtle)]"
                        >
                          <Mail className="h-3 w-3" /> Email
                        </a>
                        {c.phone && (
                          <a
                            href={`tel:${c.phone}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs hover:bg-[var(--bg-subtle)]"
                          >
                            <Phone className="h-3 w-3" /> Call
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'deals' && (
              <div className="space-y-2">
                {drawerAccount.deals?.length === 0 ? (
                  <EmptyState
                    icon={Briefcase}
                    title="No deals linked yet"
                    description="Create a deal for this account on the Pipeline board or convert a lead."
                    actionLabel="Open Pipeline"
                    onAction={() => navigate('/pipeline')}
                  />
                ) : (
                  drawerAccount.deals.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => navigate(`/pipeline?open=${d.id}`)}
                      className="fp-card w-full flex items-center justify-between gap-3 p-3.5 text-left hover:border-[var(--accent)] cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate text-[var(--text-primary)]">
                          {d.title}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Expected close: {formatDate(d.expected_close_date)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge tone={d.stage === 'Won' ? 'success' : d.stage === 'Lost' ? 'danger' : 'sky'}>
                          {d.stage}
                        </Badge>
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {formatINR(d.value_paise)}
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}

            {activeTab === 'projects' && (
              <div className="space-y-2">
                {drawerAccount.projects?.length === 0 ? (
                  <EmptyState
                    icon={FolderKanban}
                    title="No projects linked yet"
                    description="Create a project or win a deal to auto-spawn an onboarding project."
                    actionLabel="Open Projects"
                    onAction={() => navigate('/projects')}
                  />
                ) : (
                  drawerAccount.projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => navigate(`/projects?open=${p.id}`)}
                      className="fp-card w-full flex items-center justify-between gap-3 p-3.5 text-left hover:border-[var(--accent)] cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate text-[var(--text-primary)]">
                          {p.name}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {formatDate(p.start_date)} to {formatDate(p.target_end_date)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge tone="sky">{p.status}</Badge>
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
                          {Number(p.budget_hours || 0)}h
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
