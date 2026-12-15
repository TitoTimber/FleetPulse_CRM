import { globalSearch } from '../db/queries/search.sql.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const searchRecords = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) {
    return res.status(200).json({
      success: true,
      data: { accounts: [], contacts: [], leads: [], deals: [] },
    });
  }

  const results = await globalSearch(req.user.id, q);
  return res.status(200).json({
    success: true,
    data: results,
  });
});
