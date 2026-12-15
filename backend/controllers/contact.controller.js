import { z } from 'zod';
import { findAccountById } from '../db/queries/accounts.sql.js';
import {
  createContact,
  deleteContact,
  findContactById,
  listContacts,
  toggleContactFavorite,
  updateContact,
} from '../db/queries/contacts.sql.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

const optionalUuid = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.string().uuid('Invalid account identifier').nullable()
);

const tagsSchema = z.preprocess((v) => {
  if (Array.isArray(v)) return v.map((t) => String(t).trim()).filter(Boolean);
  if (typeof v === 'string') {
    return v
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  }
  return [];
}, z.array(z.string().max(40)).max(20));

export const contactSchema = z.object({
  account_id: optionalUuid.optional(),
  name: z.string().trim().min(1, 'Contact name is required').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(255),
  phone: z.string().trim().max(40).optional().nullable(),
  company: z.string().trim().max(150).optional().nullable(),
  title: z.string().trim().max(120).optional().nullable(),
  tags: tagsSchema.optional(),
  notes: z.string().trim().max(5000).optional().nullable(),
  favorite: z.boolean().optional(),
});

export const getContacts = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  const tag = typeof req.query.tag === 'string' ? req.query.tag : '';
  const favoriteOnly = req.query.favorite === 'true';
  const accountId = typeof req.query.accountId === 'string' ? req.query.accountId : '';

  const { rows, total, summary, availableTags } = await listContacts(req.user.id, {
    search,
    tag,
    favoriteOnly,
    accountId,
    limit,
    offset,
  });

  res.status(200).json({
    success: true,
    data: rows,
    pagination: buildPagination(total, limit, offset),
    summary,
    availableTags,
  });
});

export const getContactById = asyncHandler(async (req, res) => {
  const contact = await findContactById(req.user.id, req.params.id);
  if (!contact) {
    throw new ApiError(404, 'Contact not found.');
  }

  res.status(200).json({
    success: true,
    data: contact,
  });
});

export const createNewContact = asyncHandler(async (req, res) => {
  let resolvedCompany = req.body.company || null;
  if (req.body.account_id) {
    const account = await findAccountById(req.user.id, req.body.account_id);
    if (!account) {
      throw new ApiError(404, 'Account not found.');
    }
    if (!resolvedCompany) {
      resolvedCompany = account.name;
    }
  }

  const created = await createContact(req.user.id, {
    ...req.body,
    company: resolvedCompany,
  });

  res.status(201).json({
    success: true,
    data: created,
  });
});

export const updateExistingContact = asyncHandler(async (req, res) => {
  let resolvedCompany = req.body.company || null;
  if (req.body.account_id) {
    const account = await findAccountById(req.user.id, req.body.account_id);
    if (!account) {
      throw new ApiError(404, 'Account not found.');
    }
    if (!resolvedCompany) {
      resolvedCompany = account.name;
    }
  }

  const updated = await updateContact(req.user.id, req.params.id, {
    ...req.body,
    company: resolvedCompany,
  });
  if (!updated) {
    throw new ApiError(404, 'Contact not found.');
  }

  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const favoriteContactToggle = asyncHandler(async (req, res) => {
  const updated = await toggleContactFavorite(req.user.id, req.params.id);
  if (!updated) {
    throw new ApiError(404, 'Contact not found.');
  }

  res.status(200).json({
    success: true,
    data: updated,
  });
});

export const removeContact = asyncHandler(async (req, res) => {
  const deleted = await deleteContact(req.user.id, req.params.id);
  if (!deleted) {
    throw new ApiError(404, 'Contact not found.');
  }

  res.status(200).json({
    success: true,
    message: 'Contact deleted.',
  });
});
