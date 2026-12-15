import { Router } from 'express';
import {
  addDealStakeholder,
  createNewDeal,
  dealContactSchema,
  dealSchema,
  getDealById,
  getDeals,
  removeDeal,
  removeDealStakeholder,
  reorderDealsSchema,
  reorderPipelineDeals,
  updateExistingDeal,
} from '../controllers/deal.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();
router.use(protect);

// Static /reorder route MUST be registered above /:id routes to prevent UUID collision.
router.patch('/reorder', validate(reorderDealsSchema), reorderPipelineDeals);
router.get('/', getDeals);
router.get('/:id', getDealById);
router.post('/', validate(dealSchema), createNewDeal);
router.put('/:id', validate(dealSchema), updateExistingDeal);
router.delete('/:id', removeDeal);
router.post('/:id/contacts', validate(dealContactSchema), addDealStakeholder);
router.delete('/:id/contacts/:contactId', removeDealStakeholder);

export default router;

