import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const protect = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication required.');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new ApiError(401, 'Authentication required.');
  }

  if (!process.env.JWT_SECRET) {
    throw new ApiError(500, 'Server authentication configuration is incomplete.');
  }

  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const { rows } = await query(
    `SELECT id, name, email, role, company, avatar, created_at, updated_at
     FROM users
     WHERE id = $1`,
    [decoded.sub]
  );

  if (rows.length === 0) {
    throw new ApiError(401, 'User account no longer exists.');
  }

  req.user = rows[0];
  next();
});
