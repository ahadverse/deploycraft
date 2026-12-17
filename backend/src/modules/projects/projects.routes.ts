import { Router } from 'express';
import {
  createProjectSchema,
  updateEnvironmentSchema,
  updateProjectSchema,
} from '@deploycraft/shared';
import { validateRequest } from '@/core/http/validate-request';
import { checkAuth } from '@/modules/auth';
import { ProjectController } from './projects.controller';

const router = Router();

router.get('/projects', checkAuth(), ProjectController.listProjects);
router.post(
  '/projects',
  checkAuth(),
  validateRequest(createProjectSchema),
  ProjectController.createProject,
);
router.get('/projects/:id', checkAuth(), ProjectController.getProject);
router.patch(
  '/projects/:id',
  checkAuth(),
  validateRequest(updateProjectSchema),
  ProjectController.updateProject,
);
router.delete('/projects/:id', checkAuth(), ProjectController.deleteProject);
router.get('/projects/:id/environments', checkAuth(), ProjectController.listProjectEnvironments);
router.get('/environments/:id', checkAuth(), ProjectController.getEnvironment);
router.patch(
  '/environments/:id',
  checkAuth(),
  validateRequest(updateEnvironmentSchema),
  ProjectController.updateEnvironment,
);
router.get('/github/repos', checkAuth(), ProjectController.listGithubRepos);
export const ProjectRoutes = router;
