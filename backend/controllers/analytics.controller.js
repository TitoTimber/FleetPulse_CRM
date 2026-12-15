import { getAnalyticsOverview } from '../db/queries/analytics.sql.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getOverviewAnalytics = asyncHandler(async (req, res) => {
  const data = await getAnalyticsOverview(req.user.id);
  res.status(200).json({
    success: true,
    data,
  });
});
