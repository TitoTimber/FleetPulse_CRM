import { Router } from 'express';
import {
  createNewTimeEntry,
  getTimeEntries,
  getTimeEntryById,
  removeTimeEntry,
  timeEntrySchema,
  updateExistingTimeEntry,
} from '../controllers/timeEntry.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();
router.use(protect);

router.get('/', getTimeEntries);
router.get('/:id', getTimeEntryById);
router.post('/', validate(timeEntrySchema), createNewTimeEntry);
router.put('/:id', validate(timeEntrySchema), updateExistingTimeEntry);
router.delete('/:id', removeTimeEntry);

export default router;
