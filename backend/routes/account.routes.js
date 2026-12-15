import { Router } from 'express';
import {
  accountSchema,
  createNewAccount,
  getAccountById,
  getAccountOptions,
  getAccounts,
  removeAccount,
  updateExistingAccount,
} from '../controllers/account.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();
router.use(protect);

// Static route precedes /:id so 'options' is never treated as a UUID.
router.get('/options', getAccountOptions);
router.get('/', getAccounts);
router.get('/:id', getAccountById);
router.post('/', validate(accountSchema), createNewAccount);
router.put('/:id', validate(accountSchema), updateExistingAccount);
router.delete('/:id', removeAccount);

export default router;
