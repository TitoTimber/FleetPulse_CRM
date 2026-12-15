import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Building2,
  Contact2,
  LayoutGrid,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Star,
  Table2,
  Tag,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { accountsService, contactsService } from '../lib/services';
import { getInitials } from '../lib/format';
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

const contactFormSchema = z.object({
  account_id: z.string().optional().nullable(),
  name: z.string().trim().min(1, 'Contact name is required').max(120),
  email: z.string().trim().email('Enter a valid email address').max(255),
  phone: z.string().trim().max(40).optional().nullable(),
  company: z.string().trim().max(150).optional().nullable(),
  title: z.string().trim().max(120).optional().nullable(),
  tagsText: z.string().optional(),
  notes: z.string().trim().max(5000).optional().nullable(),
  favorite: z.boolean().optional(),
});

const ALL_COLUMNS = [
  { key: 'favorite', label: 'Star' },
  { key: 'name', label: 'Contact' },
  { key: 'company', label: 'Company' },
  { key: 'email', label: 'Email' },
  { key: 'tags', label: 'Tags' },
  { key: 'phone', label: 'Phone' },
  { key: 'title', label: 'Title' },
  { key: 'account_name', label: 'Account' },
];

const DEFAULT_VISIBLE_KEYS = ['favorite', 'name', 'company', 'email', 'tags'];

export default function Contacts() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [contacts, setContacts] = useState([]);
  const [accountOptions, setAccountOptions] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, limit: 25, offset: 0 });
  const [summary, setSummary] = useState({
    total_contacts: 0,
    favorite_contacts: 0,
    accounts_covered: 0,
    tagged_contacts: 0,
  });
  const [availableTags, setAvailableTags] = useState([]);

  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [offset, setOffset] = useState(0);
  const [viewMode, setViewMode] = useState('table');
  const [visibleCols, setVisibleCols] = useState(DEFAULT_VISIBLE_KEYS);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingContact, setEditingContact] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [drawerContact, setDrawerContact] = useState(null);

  const form = useForm({
    resolver: zodResolver(contactFormSchema),
    defaultValues: {
      account_id: '',
      name: '',
      email: '',
      phone: '',
      company: '',
      title: '',
      tagsText: '',
      notes: '',
      favorite: false,
    },
  });

  const loadContacts = useCallback(async () => {
    setLoading(true);
    try {
      const [contactsRes, optRes] = await Promise.all([
        contactsService.list({
          search: search.trim() || undefined,
          tag: selectedTag || undefined,
          favorite: favoriteOnly ? 'true' : undefined,
          limit: 25,
          offset,
        }),
        accountsService.options(),
      ]);
      setContacts(contactsRes.data || []);
      setPagination(contactsRes.pagination || { total: 0, limit: 25, offset: 0 });
      setSummary(
        contactsRes.summary || {
          total_contacts: 0,
          favorite_contacts: 0,
          accounts_covered: 0,
          tagged_contacts: 0,
        }
      );
      setAvailableTags(contactsRes.availableTags || []);
      setAccountOptions(optRes.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load contacts.');
    } finally {
      setLoading(false);
    }
  }, [search, selectedTag, favoriteOnly, offset]);

  useEffect(() => {
    const timer = setTimeout(loadContacts, 200);
    return () => clearTimeout(timer);
  }, [loadContacts]);

  useEffect(() => {
    const openId = searchParams.get('open');
    if (openId) {
      contactsService
        .get(openId)
        .then((res) => setDrawerContact(res.data))
        .catch(() => toast.error('Contact not found.'));
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleToggleColumn = (key) => {
    setVisibleCols((prev) =>
      prev.includes(key) ? (prev.length > 1 ? prev.filter((k) => k !== key) : prev) : [...prev, key]
    );
  };

  const handleToggleFavorite = async (e, contact) => {
    e?.stopPropagation?.();
    try {
      const res = await contactsService.toggleFavorite(contact.id);
      if (drawerContact?.id === contact.id) {
        setDrawerContact((prev) => ({ ...prev, favorite: res.data.favorite }));
      }
      loadContacts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update favorite.');
    }
  };

  const openCreateModal = () => {
    setEditingContact(null);
    form.reset({
      account_id: '',
      name: '',
      email: '',
      phone: '',
      company: '',
      title: '',
      tagsText: '',
      notes: '',
      favorite: false,
    });
    setFormOpen(true);
  };

  const openEditModal = (contact) => {
    setEditingContact(contact);
    form.reset({
      account_id: contact.account_id || '',
      name: contact.name || '',
      email: contact.email || '',
      phone: contact.phone || '',
      company: contact.company || '',
      title: contact.title || '',
      tagsText: (contact.tags || []).join(', '),
      notes: contact.notes || '',
      favorite: Boolean(contact.favorite),
    });
    setFormOpen(true);
  };

  const onSubmit = async (values) => {
    setSaving(true);
    try {
      const tags = (values.tagsText || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const payload = {
        account_id: values.account_id || null,
        name: values.name,
        email: values.email,
        phone: values.phone || null,
        company: values.company || null,
        title: values.title || null,
        tags,
        notes: values.notes || null,
        favorite: Boolean(values.favorite),
      };

      if (editingContact) {
        const res = await contactsService.update(editingContact.id, payload);
        toast.success('Contact updated.');
        if (drawerContact?.id === editingContact.id) {
          setDrawerContact({ ...drawerContact, ...res.data });
        }
      } else {
        await contactsService.create(payload);
        toast.success('Contact created.');
      }
      setFormOpen(false);
      loadContacts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save contact.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await contactsService.remove(deleteTarget.id);
      toast.success('Contact deleted.');
      if (drawerContact?.id === deleteTarget.id) {
        setDrawerContact(null);
      }
      setDeleteTarget(null);
      loadContacts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete contact.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contacts</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Stakeholder directory with favorite pinning, tag filtering, and quick reach-out.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          New Contact
        </Button>
      </div>

      {/* 4 KPI Tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Total Contacts</p>
          <p className="mt-1 text-2xl font-bold">{summary.total_contacts}</p>
        </div>
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Favorites</p>
          <p className="mt-1 text-2xl font-bold text-amber-500">{summary.favorite_contacts}</p>
        </div>
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Accounts Covered</p>
          <p className="mt-1 text-2xl font-bold text-[var(--accent)]">
            {summary.accounts_covered}
          </p>
        </div>
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Tagged Contacts</p>
          <p className="mt-1 text-2xl font-bold">{summary.tagged_contacts}</p>
        </div>
      </div>

      {/* Filters & View Toolbar */}
      <div className="space-y-3">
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
                placeholder="Search contacts by name, email, company..."
                className="h-9.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <Button
              variant={favoriteOnly ? 'primary' : 'outline'}
              size="sm"
              onClick={() => {
                setFavoriteOnly((v) => !v);
                setOffset(0);
              }}
            >
              <Star className={`h-3.5 w-3.5 ${favoriteOnly ? 'fill-current' : ''}`} />
              Favorites
            </Button>
          </div>

          <div className="flex items-center gap-2">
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

        {/* Tag Filter Chips */}
        {availableTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] mr-1">
              <Tag className="h-3 w-3" /> Tags:
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedTag('');
                setOffset(0);
              }}
              className={`rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer ${
                !selectedTag
                  ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              All
            </button>
            {availableTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setSelectedTag((prev) => (prev === tag ? '' : tag));
                  setOffset(0);
                }}
                className={`rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  selectedTag === tag
                    ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Contacts List */}
      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : contacts.length === 0 ? (
        <EmptyState
          icon={Contact2}
          title={search || selectedTag || favoriteOnly ? 'No matching contacts' : 'No contacts yet'}
          description={
            search || selectedTag || favoriteOnly
              ? 'Try clearing filters or broadening your search.'
              : 'Add your first customer stakeholder to track tags, favorites, and reach-outs.'
          }
          actionLabel={!search && !selectedTag && !favoriteOnly ? 'Create Contact' : undefined}
          onAction={!search && !selectedTag && !favoriteOnly ? openCreateModal : undefined}
        />
      ) : viewMode === 'table' ? (
        <div className="space-y-3">
          <div className="fp-card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  {visibleCols.includes('favorite') && <th className="w-12 px-4 py-3">Star</th>}
                  {visibleCols.includes('name') && <th className="px-4 py-3">Name</th>}
                  {visibleCols.includes('company') && <th className="px-4 py-3">Company</th>}
                  {visibleCols.includes('email') && <th className="px-4 py-3">Email</th>}
                  {visibleCols.includes('tags') && <th className="px-4 py-3">Tags</th>}
                  {visibleCols.includes('phone') && <th className="px-4 py-3">Phone</th>}
                  {visibleCols.includes('title') && <th className="px-4 py-3">Title</th>}
                  {visibleCols.includes('account_name') && <th className="px-4 py-3">Account</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {contacts.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setDrawerContact(c)}
                    className="hover:bg-[var(--bg-subtle)]/70 cursor-pointer transition-colors"
                  >
                    {visibleCols.includes('favorite') && (
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={(e) => handleToggleFavorite(e, c)}
                          aria-label={c.favorite ? 'Remove from favorites' : 'Pin as favorite'}
                          className="rounded-md p-1 hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              c.favorite
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-[var(--text-muted)]'
                            }`}
                          />
                        </button>
                      </td>
                    )}
                    {visibleCols.includes('name') && (
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        {c.name}
                      </td>
                    )}
                    {visibleCols.includes('company') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {c.company || c.account_name || '-'}
                      </td>
                    )}
                    {visibleCols.includes('email') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{c.email}</td>
                    )}
                    {visibleCols.includes('tags') && (
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {(c.tags || []).slice(0, 3).map((tag) => (
                            <Badge key={tag} tone="sky">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      </td>
                    )}
                    {visibleCols.includes('phone') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{c.phone || '-'}</td>
                    )}
                    {visibleCols.includes('title') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{c.title || '-'}</td>
                    )}
                    {visibleCols.includes('account_name') && (
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {c.account_name || '-'}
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
            {contacts.map((c) => (
              <div
                key={c.id}
                onClick={() => setDrawerContact(c)}
                className="fp-card p-4 space-y-3 hover:border-[var(--accent)] cursor-pointer transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-sm font-semibold text-[var(--accent)]">
                      {getInitials(c.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--text-primary)]">{c.name}</p>
                      <p className="truncate text-xs text-[var(--text-muted)]">
                        {c.title || c.company || c.account_name || 'Contact'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleToggleFavorite(e, c)}
                    aria-label="Toggle favorite"
                    className="rounded-md p-1 hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        c.favorite ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-muted)]'
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-1 text-xs text-[var(--text-secondary)]">
                  <p className="truncate">{c.email}</p>
                  {c.phone && <p>{c.phone}</p>}
                </div>

                {(c.tags || []).length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {c.tags.map((tag) => (
                      <Badge key={tag} tone="sky">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <PaginationBar pagination={pagination} onPageChange={setOffset} />
        </div>
      )}

      {/* Create / Edit Contact Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingContact ? 'Edit Contact' : 'New Contact'}
        subtitle="Link to an Account and add tags for quick filtering."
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
                placeholder="Marcus Vance"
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
                placeholder="mvance@apexfreight.in"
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
                Linked Account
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
                Company Name
              </label>
              <input
                type="text"
                {...form.register('company')}
                placeholder="Apex Freight Systems"
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Phone
              </label>
              <input
                type="text"
                {...form.register('phone')}
                placeholder="+91-98200-11223"
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Job Title
              </label>
              <input
                type="text"
                {...form.register('title')}
                placeholder="VP of Fleet Operations"
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Tags (comma separated)
            </label>
            <input
              type="text"
              {...form.register('tagsText')}
              placeholder="Decision Maker, Enterprise, Fleet Ops"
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

          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              {...form.register('favorite')}
              className="rounded border-[var(--border-strong)] accent-[var(--accent)]"
            />
            Pin to favorites
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingContact ? 'Save Changes' : 'Create Contact'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Contact"
        subtitle={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        maxWidth="max-w-md"
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete Contact'}
          </Button>
        </div>
      </Modal>

      {/* Contact Detail Drawer */}
      <Drawer
        open={Boolean(drawerContact)}
        onClose={() => setDrawerContact(null)}
        title={drawerContact?.name || ''}
        subtitle={drawerContact?.title || drawerContact?.company || 'Contact Details'}
      >
        {drawerContact && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => handleToggleFavorite(e, drawerContact)}
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    drawerContact.favorite ? 'fill-amber-400 text-amber-400' : ''
                  }`}
                />
                {drawerContact.favorite ? 'Favorited' : 'Pin Favorite'}
              </Button>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => openEditModal(drawerContact)}>
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button variant="danger" size="sm" onClick={() => setDeleteTarget(drawerContact)}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            </div>

            {/* Quick Email / Call Actions */}
            <div className="flex flex-wrap gap-2">
              <a
                href={`mailto:${drawerContact.email}`}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)]"
              >
                <Mail className="h-3.5 w-3.5" />
                Send Email
              </a>
              {drawerContact.phone && (
                <a
                  href={`tel:${drawerContact.phone}`}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Call {drawerContact.phone}
                </a>
              )}
            </div>

            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 text-sm">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Email</p>
                <p className="font-medium">{drawerContact.email}</p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Company / Account</p>
                <p className="inline-flex items-center gap-1.5 font-medium">
                  <Building2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                  {drawerContact.account_name || drawerContact.company || '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Phone</p>
                <p className="font-medium">{drawerContact.phone || '-'}</p>
              </div>
            </div>

            {(drawerContact.tags || []).length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Tags
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {drawerContact.tags.map((tag) => (
                    <Badge key={tag} tone="sky">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Notes
              </p>
              <p className="rounded-xl border border-[var(--border-subtle)] p-3.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                {drawerContact.notes || 'No notes added yet.'}
              </p>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
