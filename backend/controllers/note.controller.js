import { z } from 'zod';
import {
  createNote,
  deleteNote,
  findNoteById,
  listNotes,
  toggleNotePin,
  updateNote,
} from '../db/queries/notes.sql.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

const optionalUuid = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.string().uuid('Invalid entity identifier').nullable()
);

export const noteSchema = z.object({
  content: z.string().trim().min(1, 'Note content is required').max(5000),
  pinned: z.boolean().optional().default(false),
  lead_id: optionalUuid.optional(),
  contact_id: optionalUuid.optional(),
  deal_id: optionalUuid.optional(),
});

export const getNotes = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  const filter = ['all', 'pinned', 'linked', 'unlinked'].includes(req.query.filter)
    ? req.query.filter
    : 'all';
  const leadId = typeof req.query.leadId === 'string' ? req.query.leadId : '';
  const contactId = typeof req.query.contactId === 'string' ? req.query.contactId : '';
  const dealId = typeof req.query.dealId === 'string' ? req.query.dealId : '';
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : '';
  const sortDir = typeof req.query.sortDir === 'string' ? req.query.sortDir : 'desc';

  const { rows, total, summary } = await listNotes(req.user.id, {
    search,
    filter,
    leadId,
    contactId,
    dealId,
    sortBy,
    sortDir,
    limit,
    offset,
  });

  res.status(200).json({
    success: true,
    data: rows,
    pagination: buildPagination(total, limit, offset),
    summary,
  });
});

export const getNoteById = asyncHandler(async (req, res) => {
  const note = await findNoteById(req.user.id, req.params.id);
  if (!note) {
    throw new ApiError(404, 'Note not found.');
  }

  res.status(200).json({
    success: true,
    data: note,
  });
});

export const createNewNote = asyncHandler(async (req, res) => {
  const created = await createNote(req.user.id, req.body);
  res.status(201).json({
    success: true,
    data: created,
  });
});

export const updateExistingNote = asyncHandler(async (req, res) => {
  const updated = await updateNote(req.user.id, req.params.id, req.body);
  if (!updated) {
    throw new ApiError(404, 'Note not found.');
  }

  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const pinNoteToggle = asyncHandler(async (req, res) => {
  const updated = await toggleNotePin(req.user.id, req.params.id);
  if (!updated) {
    throw new ApiError(404, 'Note not found.');
  }

  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const removeNote = asyncHandler(async (req, res) => {
  const deleted = await deleteNote(req.user.id, req.params.id);
  if (!deleted) {
    throw new ApiError(404, 'Note not found.');
  }

  res.status(200).json({
    success: true,
    message: 'Note deleted.',
  });
});
