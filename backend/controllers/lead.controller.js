import { z } from 'zod';
import {
  bulkDeleteLeads,
  createLead,
  deleteLead,
  findLeadById,
  listLeads,
  listLeadsForExport,
  updateLead,
} from '../db/queries/leads.sql.js';
import { convertLead } from '../services/conversion.service.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

const pipelineStages = ['New', 'Qualified', 'Proposal', 'Won', 'Lost'];
const priorityLevels = ['Low', 'Medium', 'High'];

const bantSchema = z
  .object({
    budget: z.string().trim().max(300).optional(),
    authority: z.string().trim().max(300).optional(),
    need: z.string().trim().max(500).optional(),
    timeline: z.string().trim().max(300).optional(),
  })
  .optional();

export const leadSchema = z.object({
  name: z.string().trim().min(1, 'Lead name is required').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(255),
  phone: z.string().trim().max(40).optional().nullable(),
  company: z.string().trim().min(1, 'Company name is required').max(150),
  source: z.string().trim().min(1).max(60).default('Website'),
  status: z.enum(pipelineStages).default('New'),
  priority: z.enum(priorityLevels).default('Medium'),
  value_paise: z.coerce
    .number()
    .int('Value must be stored as whole paise')
    .min(0, 'Value cannot be negative')
    .default(0),
  bant_notes: bantSchema.default({}),
  mql_at: z.string().datetime().optional().nullable(),
  sql_at: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(5000).optional().nullable(),
});

export const bulkDeleteSchema = z.object({
  ids: z.array(z.string().uuid('Invalid lead ID')).min(1, 'Select at least one lead'),
});

const escapeCsvField = (value) => {
  let str = String(value ?? '');
  // Prefix formula-trigger characters to prevent spreadsheet formula injection.
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export const getLeads = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  const status = pipelineStages.includes(req.query.status) ? req.query.status : '';
  const priority = priorityLevels.includes(req.query.priority) ? req.query.priority : '';
  const source = typeof req.query.source === 'string' ? req.query.source : '';
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'created_at';
  const sortDir = typeof req.query.sortDir === 'string' ? req.query.sortDir : 'desc';

  const { rows, total, kpis, stageCounts } = await listLeads(req.user.id, {
    search,
    status,
    priority,
    source,
    sortBy,
    sortDir,
    limit,
    offset,
  });

  res.status(200).json({
    success: true,
    data: rows,
    pagination: buildPagination(total, limit, offset),
    kpis,
    stageCounts,
  });
});

export const exportLeadsCsv = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  const status = pipelineStages.includes(req.query.status) ? req.query.status : '';
  const priority = priorityLevels.includes(req.query.priority) ? req.query.priority : '';
  const source = typeof req.query.source === 'string' ? req.query.source : '';
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'created_at';
  const sortDir = typeof req.query.sortDir === 'string' ? req.query.sortDir : 'desc';

  const rows = await listLeadsForExport(req.user.id, {
    search,
    status,
    priority,
    source,
    sortBy,
    sortDir,
  });

  const headers = [
    'ID',
    'Name',
    'Email',
    'Phone',
    'Company',
    'Source',
    'Status',
    'Priority',
    'Value (INR)',
    'Converted',
    'Created At',
  ];

  const csvLines = [headers.map(escapeCsvField).join(',')];

  for (const row of rows) {
    const valueInr = (Number(row.value_paise || 0) / 100).toFixed(2);
    csvLines.push(
      [
        row.id,
        row.name,
        row.email,
        row.phone || '',
        row.company,
        row.source,
        row.status,
        row.priority,
        valueInr,
        row.is_converted ? 'Yes' : 'No',
        row.created_at ? new Date(row.created_at).toISOString() : '',
      ]
        .map(escapeCsvField)
        .join(',')
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="fleetpulse-leads.csv"');
  res.status(200).send(csvLines.join('\r\n'));
});

export const getLeadById = asyncHandler(async (req, res) => {
  const lead = await findLeadById(req.user.id, req.params.id);
  if (!lead) {
    throw new ApiError(404, 'Lead not found.');
  }

  res.status(200).json({
    success: true,
    data: lead,
  });
});

export const createNewLead = asyncHandler(async (req, res) => {
  const created = await createLead(req.user.id, req.body);
  res.status(201).json({
    success: true,
    data: created,
  });
});

export const updateExistingLead = asyncHandler(async (req, res) => {
  const updated = await updateLead(req.user.id, req.params.id, req.body);
  if (!updated) {
    throw new ApiError(404, 'Lead not found.');
  }

  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const removeLead = asyncHandler(async (req, res) => {
  const deleted = await deleteLead(req.user.id, req.params.id);
  if (!deleted) {
    throw new ApiError(404, 'Lead not found.');
  }

  res.status(200).json({
    success: true,
    message: 'Lead deleted.',
  });
});

export const bulkRemoveLeads = asyncHandler(async (req, res) => {
  const deletedIds = await bulkDeleteLeads(req.user.id, req.body.ids);
  res.status(200).json({
    success: true,
    deletedIds,
    deletedCount: deletedIds.length,
  });
});

export const convertLeadEndpoint = asyncHandler(async (req, res) => {
  const result = await convertLead(req.user.id, req.params.id);
  res.status(201).json({
    success: true,
    data: result,
  });
});
