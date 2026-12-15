import { z } from 'zod';
import {
  createTask,
  deleteTask,
  findTaskById,
  listTasks,
  updateTask,
} from '../db/queries/tasks.sql.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

// Reject 'Overdue' on write because overdue status is computed at read time from due_date and status.
const taskStatuses = ['Pending', 'In Progress', 'Completed'];
const priorityLevels = ['Low', 'Medium', 'High'];

const optionalUuid = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.string().uuid('Invalid identifier').nullable()
);

const optionalDate = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format').nullable()
);

export const taskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(180),
  description: z.string().trim().max(5000).optional().nullable(),
  start_date: optionalDate.optional(),
  due_date: z.string().min(1, 'Due date is required').refine(
    (v) => !Number.isNaN(new Date(v).getTime()),
    'Invalid due date'
  ),
  status: z.enum(taskStatuses).default('Pending'),
  priority: z.enum(priorityLevels).default('Medium'),
  related_lead_id: optionalUuid.optional(),
  related_contact_id: optionalUuid.optional(),
  related_deal_id: optionalUuid.optional(),
  project_id: optionalUuid.optional(),
  is_milestone: z.boolean().optional().default(false),
});

export const getTasks = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  const status = taskStatuses.includes(req.query.status) ? req.query.status : '';
  const priority = priorityLevels.includes(req.query.priority) ? req.query.priority : '';
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  const overdueOnly = req.query.overdue === 'true';
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'due_date';
  const sortDir = typeof req.query.sortDir === 'string' ? req.query.sortDir : 'asc';

  const { rows, total, summary } = await listTasks(req.user.id, {
    search,
    status,
    priority,
    projectId,
    overdueOnly,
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

export const getTaskById = asyncHandler(async (req, res) => {
  const task = await findTaskById(req.user.id, req.params.id);
  if (!task) {
    throw new ApiError(404, 'Task not found.');
  }

  res.status(200).json({
    success: true,
    data: task,
  });
});

export const createNewTask = asyncHandler(async (req, res) => {
  const created = await createTask(req.user.id, req.body);
  res.status(201).json({
    success: true,
    data: created,
  });
});

export const updateExistingTask = asyncHandler(async (req, res) => {
  const updated = await updateTask(req.user.id, req.params.id, req.body);
  if (!updated) {
    throw new ApiError(404, 'Task not found.');
  }

  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const removeTask = asyncHandler(async (req, res) => {
  const deleted = await deleteTask(req.user.id, req.params.id);
  if (!deleted) {
    throw new ApiError(404, 'Task not found.');
  }

  res.status(200).json({
    success: true,
    message: 'Task deleted.',
  });
});
