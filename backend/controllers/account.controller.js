import { z } from 'zod';
import {
  createAccount,
  deleteAccount,
  findAccountById,
  findAccountContacts,
  findAccountDeals,
  findAccountProjects,
  findChildAccounts,
  listAccountOptions,
  listAccounts,
  updateAccount,
} from '../db/queries/accounts.sql.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

const optionalUuid = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.string().uuid('Invalid account identifier').nullable()
);

const optionalInt = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
  z.number().int().min(0, 'Employee count must be 0 or greater').nullable()
);

export const accountSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required').max(150),
  parent_account_id: optionalUuid.optional(),
  domain: z.string().trim().max(150).optional().nullable(),
  industry: z.string().trim().max(100).optional().nullable(),
  employee_count: optionalInt.optional(),
  website: z.string().trim().max(500).optional().nullable(),
});

export const getAccounts = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const search = typeof req.query.search === 'string' ? req.query.search : '';

  const { rows, total } = await listAccounts(req.user.id, { search, limit, offset });

  res.status(200).json({
    success: true,
    data: rows,
    pagination: buildPagination(total, limit, offset),
  });
});

export const getAccountOptions = asyncHandler(async (req, res) => {
  const rows = await listAccountOptions(req.user.id);
  res.status(200).json({
    success: true,
    data: rows,
  });
});

export const getAccountById = asyncHandler(async (req, res) => {
  const account = await findAccountById(req.user.id, req.params.id);
  if (!account) {
    throw new ApiError(404, 'Account not found.');
  }

  const [childAccounts, contacts, deals, projects] = await Promise.all([
    findChildAccounts(req.user.id, account.id),
    findAccountContacts(req.user.id, account.id),
    findAccountDeals(req.user.id, account.id),
    findAccountProjects(req.user.id, account.id),
  ]);

  res.status(200).json({
    success: true,
    data: {
      ...account,
      child_accounts: childAccounts,
      contacts,
      deals,
      projects,
    },
  });
});

export const createNewAccount = asyncHandler(async (req, res) => {
  if (req.body.parent_account_id) {
    const parent = await findAccountById(req.user.id, req.body.parent_account_id);
    if (!parent) {
      throw new ApiError(404, 'Parent account not found.');
    }
  }

  const created = await createAccount(req.user.id, req.body);
  res.status(201).json({
    success: true,
    data: created,
  });
});

export const updateExistingAccount = asyncHandler(async (req, res) => {
  if (req.body.parent_account_id) {
    if (req.body.parent_account_id === req.params.id) {
      throw new ApiError(400, 'An account cannot be its own parent.');
    }
    const parent = await findAccountById(req.user.id, req.body.parent_account_id);
    if (!parent) {
      throw new ApiError(404, 'Parent account not found.');
    }
  }

  const updated = await updateAccount(req.user.id, req.params.id, req.body);
  if (!updated) {
    throw new ApiError(404, 'Account not found.');
  }

  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const removeAccount = asyncHandler(async (req, res) => {
  const deleted = await deleteAccount(req.user.id, req.params.id);
  if (!deleted) {
    throw new ApiError(404, 'Account not found.');
  }

  res.status(200).json({
    success: true,
    message: 'Account deleted.',
  });
});
