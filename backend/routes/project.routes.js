import { Router } from 'express';
import {
  createNewProject,
  getProjectById,
  getProjects,
  projectSchema,
  removeProject,
  updateExistingProject,
} from '../controllers/project.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();
router.use(protect);

router.get('/', getProjects);
router.get('/:id', getProjectById);
router.post('/', validate(projectSchema), createNewProject);
router.put('/:id', validate(projectSchema), updateExistingProject);
router.delete('/:id', removeProject);

export default router;
