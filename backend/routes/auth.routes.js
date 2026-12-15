import { Router } from 'express';
import {
  changePassword,
  getMe,
  login,
  loginSchema,
  passwordSchema,
  profileSchema,
  register,
  registerSchema,
  updateProfile,
} from '../controllers/auth.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();

router.post('/register', validate(registerSchema), register);
router.post('/login', validate(loginSchema), login);
router.get('/me', protect, getMe);
router.put('/profile', protect, validate(profileSchema), updateProfile);
router.put('/password', protect, validate(passwordSchema), changePassword);

export default router;
