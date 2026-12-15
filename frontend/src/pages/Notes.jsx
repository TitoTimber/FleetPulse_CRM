import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Briefcase,
  Contact2,
  Pencil,
  Pin,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDate } from '../lib/format';
import {
  contactsService,
  dealsService,
  leadsService,
  notesService,
} from '../lib/services';
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  PaginationBar,
  Skeleton,
} from '../components/ui';

const noteFormSchema = z.object({
  content: z.string().trim().min(1, 'Note content is required').max(5000),
  pinned: z.boolean().default(false),
  lead_id: z.string().optional().nullable(),
  contact_id: z.string().optional().nullable(),
  deal_id: z.string().optional().nullable(),
});

const FILTER_CHIPS = [
  { key: 'all', label: 'All' },
  { key: 'pinned', label: 'Pinned' },
  { key: 'linked', label: 'Linked' },
  { key: 'unlinked', label: 'Unlinked' },
];

export default function Notes() {
  const navigate = useNavigate();
  const [notes, setNotes] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, limit: 25, offset: 0 });
  const [summary, setSummary] = useState({
    total_notes: 0,
    pinned_notes: 0,
    linked_notes: 0,
    unlinked_notes: 0,
  });

  const [leadOptions, setLeadOptions] = useState([]);
  const [contactOptions, setContactOptions] = useState([]);
  const [dealOptions, setDealOptions] = useState([]);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const form = useForm({
    resolver: zodResolver(noteFormSchema),
    defaultValues: {
      content: '',
      pinned: false,
      lead_id: '',
      contact_id: '',
      deal_id: '',
    },
  });

  const loadNotes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await notesService.list({
        search: search.trim() || undefined,
        filter,
        limit: 25,
        offset,
      });
      setNotes(res.data || []);
      setPagination(res.pagination || { total: 0, limit: 25, offset: 0 });
      setSummary(
        res.summary || {
          total_notes: 0,
          pinned_notes: 0,
          linked_notes: 0,
          unlinked_notes: 0,
        }
      );
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load notes.');
    } finally {
      setLoading(false);
    }
  }, [search, filter, offset]);

  useEffect(() => {
    const timer = setTimeout(loadNotes, 200);
    return () => clearTimeout(timer);
  }, [loadNotes]);

  useEffect(() => {
    Promise.all([
      leadsService.list({ limit: 100, offset: 0 }),
      contactsService.list({ limit: 100, offset: 0 }),
      dealsService.list({ limit: 100, offset: 0 }),
    ])
      .then(([l, c, d]) => {
        setLeadOptions(l.data || []);
        setContactOptions(c.data || []);
        setDealOptions(d.data || []);
      })
      .catch(() => {});
  }, []);

  const openCreateModal = () => {
    setEditingNote(null);
    form.reset({
      content: '',
      pinned: false,
      lead_id: '',
      contact_id: '',
      deal_id: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (note) => {
    setEditingNote(note);
    form.reset({
      content: note.content || '',
      pinned: Boolean(note.pinned),
      lead_id: note.lead_id || '',
      contact_id: note.contact_id || '',
      deal_id: note.deal_id || '',
    });
    setFormOpen(true);
  };

  const onSubmit = async (values) => {
    setSaving(true);
    try {
      const payload = {
        content: values.content,
        pinned: Boolean(values.pinned),
        lead_id: values.lead_id || null,
        contact_id: values.contact_id || null,
        deal_id: values.deal_id || null,
      };
      if (editingNote) {
        await notesService.update(editingNote.id, payload);
        toast.success('Note updated.');
      } else {
        await notesService.create(payload);
        toast.success('Note created.');
      }
      setFormOpen(false);
      loadNotes();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save note.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (note) => {
    try {
      await notesService.togglePin(note.id);
      loadNotes();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to toggle pin.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await notesService.remove(deleteTarget.id);
      toast.success('Note deleted.');
      setDeleteTarget(null);
      loadNotes();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete note.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Notes</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Capture call takeaways and pin key context linked across Leads, Contacts, and Deals.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          New Note
        </Button>
      </div>

      {/* 4 KPI Tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Total Notes</p>
          <p className="mt-1 text-2xl font-bold">{summary.total_notes}</p>
        </div>
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Pinned</p>
          <p className="mt-1 text-2xl font-bold text-[var(--accent)]">{summary.pinned_notes}</p>
        </div>
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Linked</p>
          <p className="mt-1 text-2xl font-bold text-[var(--success)]">{summary.linked_notes}</p>
        </div>
        <div className="fp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Unlinked</p>
          <p className="mt-1 text-2xl font-bold">{summary.unlinked_notes}</p>
        </div>
      </div>

      {/* Search & Filter Chips */}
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
            placeholder="Search notes content..."
            className="h-9.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FILTER_CHIPS.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => {
                setFilter(chip.key);
                setOffset(0);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                filter === chip.key
                  ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Masonry Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="fp-card p-4 space-y-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-4 w-32" />
            </div>
          ))}
        </div>
      ) : notes.length === 0 ? (
        <EmptyState
          icon={StickyNote}
          title={search || filter !== 'all' ? 'No matching notes' : 'No notes yet'}
          description={
            search || filter !== 'all'
              ? 'Try clearing filters or searching with different keywords.'
              : 'Add your first note to capture call summaries and link them to CRM records.'
          }
          actionLabel={!search && filter === 'all' ? 'Create Note' : undefined}
          onAction={!search && filter === 'all' ? openCreateModal : undefined}
        />
      ) : (
        <div className="space-y-4">
          <div className="columns-1 sm:columns-2 lg:columns-3 gap-4">
            {notes.map((note) => (
              <article
                key={note.id}
                className={`fp-card break-inside-avoid mb-4 p-4 space-y-3 ${
                  note.pinned ? 'border-[var(--accent)]/60 ring-1 ring-[var(--accent)]/20' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {note.pinned && <Badge tone="sky">Pinned</Badge>}
                    <span className="text-xs text-[var(--text-muted)]">
                      {formatDate(note.created_at)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleTogglePin(note)}
                      aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                      className={`rounded-md p-1.5 hover:bg-[var(--bg-subtle)] cursor-pointer ${
                        note.pinned ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      <Pin className={`h-3.5 w-3.5 ${note.pinned ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(note)}
                      aria-label="Edit note"
                      className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(note)}
                      aria-label="Delete note"
                      className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                  {note.content}
                </p>

                {(note.lead_id || note.contact_id || note.deal_id) && (
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
                    {note.lead_id && (
                      <button
                        type="button"
                        onClick={() => navigate(`/leads?open=${note.lead_id}`)}
                        className="cursor-pointer"
                      >
                        <Badge tone="warning">
                          <Users className="h-3 w-3" />
                          {note.lead_name || 'Lead'}
                        </Badge>
                      </button>
                    )}
                    {note.contact_id && (
                      <button
                        type="button"
                        onClick={() => navigate(`/contacts?open=${note.contact_id}`)}
                        className="cursor-pointer"
                      >
                        <Badge tone="neutral">
                          <Contact2 className="h-3 w-3" />
                          {note.contact_name || 'Contact'}
                        </Badge>
                      </button>
                    )}
                    {note.deal_id && (
                      <button
                        type="button"
                        onClick={() => navigate(`/pipeline?open=${note.deal_id}`)}
                        className="cursor-pointer"
                      >
                        <Badge tone="sky">
                          <Briefcase className="h-3 w-3" />
                          {note.deal_title || 'Deal'}
                        </Badge>
                      </button>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
          <PaginationBar pagination={pagination} onPageChange={setOffset} />
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingNote ? 'Edit Note' : 'New Note'}
        subtitle="Write a note and optionally link it to a Lead, Contact, or Deal."
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Note Content *
            </label>
            <textarea
              rows={4}
              {...form.register('content')}
              placeholder="Write meeting notes, objections, or next steps..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
            {form.formState.errors.content && (
              <p className="mt-1 text-xs text-[var(--danger)]">
                {form.formState.errors.content.message}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Link Lead
              </label>
              <select
                {...form.register('lead_id')}
                className="h-9.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">None</option>
                {leadOptions.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.company})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Link Contact
              </label>
              <select
                {...form.register('contact_id')}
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

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Link Deal
              </label>
              <select
                {...form.register('deal_id')}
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
          </div>

          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              {...form.register('pinned')}
              className="rounded border-[var(--border-strong)] accent-[var(--accent)]"
            />
            Pin this note to the top
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingNote ? 'Save Changes' : 'Create Note'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Note"
        subtitle="Are you sure you want to remove this note?"
        maxWidth="max-w-md"
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete Note'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
