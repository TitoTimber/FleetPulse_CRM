import { z } from 'zod';
import {
  createTimeEntry,
  deleteTimeEntry,
  findTimeEntryById,
  listTimeEntries,
  updateTimeEntry,
} from '../db/queries/timeEntries.sql.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

const optionalUuid = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.string().uuid('Invalid identifier').nullable()
);

export const timeEntrySchema = z
  .object({
    project_id: z.string().uuid('Valid project is required'),
    task_id: optionalUuid.optional(),
    description: z.string().trim().max(240).optional().nullable(),
    started_at: z.string().refine((v) => !Number.isNaN(new Date(v).getTime()), 'Invalid start time'),
    ended_at: z.string().refine((v) => !Number.isNaN(new Date(v).getTime()), 'Invalid end time'),
    is_billable: z.boolean().optional().default(true),
    hourly_rate_paise_snapshot: z.coerce
      .number()
      .int('Hourly rate must be integer paise')
      .min(0, 'Hourly rate cannot be negative')
      .default(0),
  })
  .refine((data) => new Date(data.ended_at).getTime() > new Date(data.started_at).getTime(), {
    message: 'End time must be after start time',
    path: ['ended_at'],
  });

export const getTimeEntries = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  const billableOnly =
    req.query.billable === 'true' ? true : req.query.billable === 'false' ? false : null;
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'started_at';
  const sortDir = typeof req.query.sortDir === 'string' ? req.query.sortDir : 'desc';

  const { rows, total } = await listTimeEntries(req.user.id, {
    projectId,
    billableOnly,
    sortBy,
    sortDir,
    limit,
    offset,
  });

  res.status(200).json({
    success: true,
    data: rows,
    pagination: buildPagination(total, limit, offset),
  });
});

export const getTimeEntryById = asyncHandler(async (req, res) => {
  const entry = await findTimeEntryById(req.user.id, req.params.id);
  if (!entry) {
    throw new ApiError(404, 'Time entry not found.');
  }

  res.status(200).json({
    success: true,
    data: entry,
  });
});

export const createNewTimeEntry = asyncHandler(async (req, res) => {
  const created = await createTimeEntry(req.user.id, req.body);
  res.status(201).json({
    success: true,
    data: created,
  });
});

export const updateExistingTimeEntry = asyncHandler(async (req, res) => {
  const updated = await updateTimeEntry(req.user.id, req.params.id, req.body);
  if (!updated) {
    throw new ApiError(404, 'Time entry not found.');
  }

  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const removeTimeEntry = asyncHandler(async (req, res) => {
  const deleted = await deleteTimeEntry(req.user.id, req.params.id);
  if (!deleted) {
    throw new ApiError(404, 'Time entry not found.');
  }

  res.status(200).json({
    success: true,
    message: 'Time entry deleted.',
  });
});
