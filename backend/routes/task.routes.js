import { Router } from 'express';
import {
  createNewTask,
  getTaskById,
  getTasks,
  removeTask,
  taskSchema,
  updateExistingTask,
} from '../controllers/task.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();
router.use(protect);

router.get('/', getTasks);
router.get('/:id', getTaskById);
router.post('/', validate(taskSchema), createNewTask);
router.put('/:id', validate(taskSchema), updateExistingTask);
router.delete('/:id', removeTask);

export default router;
