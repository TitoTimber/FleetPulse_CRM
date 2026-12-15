import { z } from 'zod';
import {
  createProject,
  deleteProject,
  findProjectById,
  listProjects,
  updateProject,
} from '../db/queries/projects.sql.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

const projectStatuses = ['Planning', 'Active', 'On Hold', 'Completed'];

const optionalUuid = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.string().uuid('Invalid identifier').nullable()
);

export const projectSchema = z
  .object({
    account_id: optionalUuid.optional(),
    deal_id: optionalUuid.optional(),
    name: z.string().trim().min(1, 'Project name is required').max(160),
    description: z.string().trim().max(5000).optional().nullable(),
    status: z.enum(projectStatuses).default('Planning'),
    budget_hours: z.coerce.number().min(0, 'Budget hours must be 0 or greater').default(0),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
    target_end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  })
  .refine((data) => data.target_end_date >= data.start_date, {
    message: 'Target end date must be on or after start date',
    path: ['target_end_date'],
  });

export const getProjects = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  const status = projectStatuses.includes(req.query.status) ? req.query.status : '';
  const accountId = typeof req.query.accountId === 'string' ? req.query.accountId : '';
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'created_at';
  const sortDir = typeof req.query.sortDir === 'string' ? req.query.sortDir : 'desc';

  const { rows, total } = await listProjects(req.user.id, {
    search,
    status,
    accountId,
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

export const getProjectById = asyncHandler(async (req, res) => {
  const project = await findProjectById(req.user.id, req.params.id);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  res.status(200).json({
    success: true,
    data: project,
  });
});

export const createNewProject = asyncHandler(async (req, res) => {
  const created = await createProject(req.user.id, req.body);
  res.status(201).json({
    success: true,
    data: created,
  });
});

export const updateExistingProject = asyncHandler(async (req, res) => {
  const updated = await updateProject(req.user.id, req.params.id, req.body);
  if (!updated) {
    throw new ApiError(404, 'Project not found.');
  }

  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const removeProject = asyncHandler(async (req, res) => {
  const deleted = await deleteProject(req.user.id, req.params.id);
  if (!deleted) {
    throw new ApiError(404, 'Project not found.');
  }

  res.status(200).json({
    success: true,
    message: 'Project deleted.',
  });
});
