import jwt from 'jsonwebtoken';
import { ApiError } from './apiError.js';

export const generateToken = (userId) => {
  if (!process.env.JWT_SECRET) {
    throw new ApiError(500, 'Server authentication configuration is incomplete.');
  }
  return jwt.sign({ sub: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};
