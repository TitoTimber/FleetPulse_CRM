import { Router } from 'express';
import {
  contactSchema,
  createNewContact,
  favoriteContactToggle,
  getContactById,
  getContacts,
  removeContact,
  updateExistingContact,
} from '../controllers/contact.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();
router.use(protect);

router.get('/', getContacts);
router.get('/:id', getContactById);
router.post('/', validate(contactSchema), createNewContact);
router.put('/:id', validate(contactSchema), updateExistingContact);
router.patch('/:id/favorite', favoriteContactToggle);
router.delete('/:id', removeContact);

export default router;
