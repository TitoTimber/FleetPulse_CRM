import { Router } from 'express';
import {
  createNewNote,
  getNoteById,
  getNotes,
  noteSchema,
  pinNoteToggle,
  removeNote,
  updateExistingNote,
} from '../controllers/note.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();
router.use(protect);

router.get('/', getNotes);
router.get('/:id', getNoteById);
router.post('/', validate(noteSchema), createNewNote);
router.put('/:id', validate(noteSchema), updateExistingNote);
router.patch('/:id/pin', pinNoteToggle);
router.delete('/:id', removeNote);

export default router;
