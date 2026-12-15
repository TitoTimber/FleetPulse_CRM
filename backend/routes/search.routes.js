import { Router } from 'express';
import { searchRecords } from '../controllers/search.controller.js';
import { protect } from '../middleware/auth.middleware.js';

const router = Router();
router.use(protect);

router.get('/', searchRecords);

export default router;
