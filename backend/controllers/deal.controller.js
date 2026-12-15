import { z } from 'zod';
import {
  createDeal,
  deleteDeal,
  findDealById,
  linkDealContact,
  listDeals,
  reorderDeals,
  unlinkDealContact,
  updateDeal,
} from '../db/queries/deals.sql.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

const pipelineStages = ['New', 'Qualified', 'Proposal', 'Won', 'Lost'];
const priorityLevels = ['Low', 'Medium', 'High'];

const optionalUuid = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.string().uuid('Invalid identifier').nullable()
);

const optionalDate = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format').nullable()
);

export const dealSchema = z.object({
  account_id: optionalUuid.optional(),
  lead_id: optionalUuid.optional(),
  title: z.string().trim().min(1, 'Deal title is required').max(160),
  stage: z.enum(pipelineStages).default('New'),
  priority: z.enum(priorityLevels).default('Medium'),
  source: z.string().trim().min(1).max(60).default('Website'),
  value_paise: z.coerce
    .number()
    .int('Value must be stored as whole paise')
    .min(0, 'Value cannot be negative')
    .default(0),
  expected_close_date: optionalDate.optional(),
  actual_close_date: optionalDate.optional(),
  notes: z.string().trim().max(5000).optional().nullable(),
});

export const reorderDealsSchema = z.object({
  dealId: z.string().uuid('Invalid deal ID'),
  targetStage: z.enum(pipelineStages),
  orderedIds: z.array(z.string().uuid('Invalid deal ID')).min(1),
});

export const dealContactSchema = z.object({
  contact_id: z.string().uuid('Invalid contact ID'),
  role: z.string().trim().min(1).max(60).default('Stakeholder'),
});

export const getDeals = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  const stage = pipelineStages.includes(req.query.stage) ? req.query.stage : '';
  const priority = priorityLevels.includes(req.query.priority) ? req.query.priority : '';
  const accountId = typeof req.query.accountId === 'string' ? req.query.accountId : '';
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'board_order';
  const sortDir = typeof req.query.sortDir === 'string' ? req.query.sortDir : 'asc';

  const { rows, total, stageTotals } = await listDeals(req.user.id, {
    search,
    stage,
    priority,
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
    stageTotals,
  });
});

export const getDealById = asyncHandler(async (req, res) => {
  const deal = await findDealById(req.user.id, req.params.id);
  if (!deal) {
    throw new ApiError(404, 'Deal not found.');
  }

  res.status(200).json({
    success: true,
    data: deal,
  });
});

export const createNewDeal = asyncHandler(async (req, res) => {
  const created = await createDeal(req.user.id, req.body);
  res.status(201).json({
    success: true,
    data: created,
  });
});

export const updateExistingDeal = asyncHandler(async (req, res) => {
  const updated = await updateDeal(req.user.id, req.params.id, req.body);
  if (!updated) {
    throw new ApiError(404, 'Deal not found.');
  }

  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const reorderPipelineDeals = asyncHandler(async (req, res) => {
  const updated = await reorderDeals(req.user.id, req.body);
  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const addDealStakeholder = asyncHandler(async (req, res) => {
  await linkDealContact(req.user.id, req.params.id, req.body.contact_id, req.body.role);
  const deal = await findDealById(req.user.id, req.params.id);
  res.status(200).json({
    success: true,
    data: deal,
  });
});

export const removeDealStakeholder = asyncHandler(async (req, res) => {
  await unlinkDealContact(req.user.id, req.params.id, req.params.contactId);
  const deal = await findDealById(req.user.id, req.params.id);
  res.status(200).json({
    success: true,
    data: deal,
  });
});

export const removeDeal = asyncHandler(async (req, res) => {
  const deleted = await deleteDeal(req.user.id, req.params.id);
  if (!deleted) {
    throw new ApiError(404, 'Deal not found.');
  }

  res.status(200).json({
    success: true,
    message: 'Deal deleted.',
  });
});

