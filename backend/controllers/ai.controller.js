import { z } from 'zod';
import {
  generateOutreachEmail,
  generateSalesInsights,
  getAiStatus,
  summarizeDeal,
  summarizeLead,
} from '../services/ai.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const leadSummarySchema = z.object({
  leadId: z.string().uuid('Invalid lead ID'),
});

export const dealSummarySchema = z.object({
  dealId: z.string().uuid('Invalid deal ID'),
});

export const generateEmailSchema = z
  .object({
    leadId: z.string().uuid('Invalid lead ID').optional().nullable(),
    dealId: z.string().uuid('Invalid deal ID').optional().nullable(),
    purpose: z.string().trim().min(2, 'Email purpose is required').max(120),
    tone: z.string().trim().min(2, 'Email tone is required').max(60),
  })
  .refine((data) => Boolean(data.leadId || data.dealId), {
    message: 'Either leadId or dealId is required',
  });

export const aiStatus = asyncHandler(async (_req, res) => {
  const status = getAiStatus();
  res.status(200).json({
    success: true,
    ...status,
  });
});

export const aiLeadSummary = asyncHandler(async (req, res) => {
  const result = await summarizeLead(req.user.id, req.body.leadId);
  res.status(200).json({
    success: true,
    data: result.assessment,
    record: result.record,
  });
});

export const aiDealSummary = asyncHandler(async (req, res) => {
  const result = await summarizeDeal(req.user.id, req.body.dealId);
  res.status(200).json({
    success: true,
    data: result.assessment,
    record: result.record,
  });
});

export const salesInsightsSchema = z.object({
  prompt: z.string().trim().max(500).optional().default(''),
});

export const aiGenerateEmail = asyncHandler(async (req, res) => {
  const result = await generateOutreachEmail(req.user, req.body);
  res.status(200).json({
    success: true,
    data: result,
  });
});

export const aiSalesInsights = asyncHandler(async (req, res) => {
  const result = await generateSalesInsights(req.user.id, req.body?.prompt || '');
  res.status(200).json({
    success: true,
    data: result,
  });
});
