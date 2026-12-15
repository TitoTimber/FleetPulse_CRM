import bcrypt from 'bcryptjs';
import { z } from 'zod';
import {
  createUser,
  findUserAuthById,
  findUserByEmail,
  findUserById,
  updateUserPassword,
  updateUserProfile,
} from '../db/queries/auth.sql.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateToken } from '../utils/generateToken.js';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(255),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  company: z.string().trim().max(150).optional().nullable(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  company: z.string().trim().max(150).optional().nullable(),
  avatar: z.string().trim().max(500).optional().nullable(),
});

export const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
});

const sanitizeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  company: user.company,
  avatar: user.avatar,
  created_at: user.created_at,
  updated_at: user.updated_at,
});

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, company } = req.body;
  const existing = await findUserByEmail(email);
  if (existing) {
    throw new ApiError(409, 'An account with that email already exists.');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await createUser({ name, email, passwordHash, company });
  const token = generateToken(user.id);

  res.status(201).json({
    success: true,
    token,
    user: sanitizeUser(user),
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await findUserByEmail(email);
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const token = generateToken(user.id);
  res.status(200).json({
    success: true,
    token,
    user: sanitizeUser(user),
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await findUserById(req.user.id);
  if (!user) {
    throw new ApiError(404, 'User not found.');
  }
  res.status(200).json({
    success: true,
    user: sanitizeUser(user),
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, company, avatar } = req.body;
  const updated = await updateUserProfile(req.user.id, { name, company, avatar });
  if (!updated) {
    throw new ApiError(404, 'User not found.');
  }
  res.status(200).json({
    success: true,
    user: sanitizeUser(updated),
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const authRecord = await findUserAuthById(req.user.id);
  if (!authRecord) {
    throw new ApiError(404, 'User not found.');
  }

  const valid = await bcrypt.compare(currentPassword, authRecord.password_hash);
  if (!valid) {
    // Return 400 instead of 401 so authenticated settings form does not trigger global 401 logout.
    throw new ApiError(400, 'Current password is incorrect.');
  }

  const newHash = await bcrypt.hash(newPassword, 10);
  await updateUserPassword(req.user.id, newHash);

  res.status(200).json({
    success: true,
    message: 'Password updated successfully.',
  });
});
