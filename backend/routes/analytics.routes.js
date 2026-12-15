import { Router } from 'express';
import { getOverviewAnalytics } from '../controllers/analytics.controller.js';
import { protect } from '../middleware/auth.middleware.js';

const router = Router();
router.use(protect);

router.get('/overview', getOverviewAnalytics);

export default router;
