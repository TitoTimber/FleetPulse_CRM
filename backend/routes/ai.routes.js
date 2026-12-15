import { Router } from 'express';
import {
  aiDealSummary,
  aiGenerateEmail,
  aiLeadSummary,
  aiSalesInsights,
  aiStatus,
  dealSummarySchema,
  generateEmailSchema,
  leadSummarySchema,
  salesInsightsSchema,
} from '../controllers/ai.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();
router.use(protect);

router.get('/status', aiStatus);
router.post('/lead-summary', validate(leadSummarySchema), aiLeadSummary);
router.post('/deal-summary', validate(dealSummarySchema), aiDealSummary);
router.post('/generate-email', validate(generateEmailSchema), aiGenerateEmail);
router.post('/sales-insights', validate(salesInsightsSchema), aiSalesInsights);

export default router;

