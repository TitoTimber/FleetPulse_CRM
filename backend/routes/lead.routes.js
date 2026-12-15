import { Router } from 'express';
import {
  bulkDeleteSchema,
  bulkRemoveLeads,
  convertLeadEndpoint,
  createNewLead,
  exportLeadsCsv,
  getLeadById,
  getLeads,
  leadSchema,
  removeLead,
  updateExistingLead,
} from '../controllers/lead.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();
router.use(protect);

// Static paths precede /:id; leads intentionally have no Kanban reorder route.
router.get('/export', exportLeadsCsv);
router.post('/bulk-delete', validate(bulkDeleteSchema), bulkRemoveLeads);
router.get('/', getLeads);
router.get('/:id', getLeadById);
router.post('/', validate(leadSchema), createNewLead);
router.post('/:id/convert', convertLeadEndpoint);
router.put('/:id', validate(leadSchema), updateExistingLead);
router.delete('/:id', removeLead);

export default router;
