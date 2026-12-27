import { Router } from 'express';
import {
  createEnvironmentSchema,
  createProjectSchema,
  saveEnvSchema,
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
router.get('/projects/:id/preview', checkAuth(), ProjectController.getProjectPreview);
router.patch(
  '/projects/:id',
  checkAuth(),
  validateRequest(updateProjectSchema),
  ProjectController.updateProject,
);
router.delete('/projects/:id', checkAuth(), ProjectController.deleteProject);
router.get('/projects/:id/environments', checkAuth(), ProjectController.listProjectEnvironments);
router.post(
  '/projects/:id/environments',
  checkAuth(),
  validateRequest(createEnvironmentSchema),
  ProjectController.createEnvironment,
);
router.get('/environments/:id', checkAuth(), ProjectController.getEnvironment);
router.patch(
  '/environments/:id',
  checkAuth(),
  validateRequest(updateEnvironmentSchema),
  ProjectController.updateEnvironment,
);
router.delete('/environments/:id', checkAuth(), ProjectController.deleteEnvironment);
router.get('/environments/:id/env-vars', checkAuth(), ProjectController.listEnvironmentVariables);
router.put(
  '/environments/:id/env-vars',
  checkAuth(),
  validateRequest(saveEnvSchema),
  ProjectController.saveEnvironmentVariables,
);
router.patch(
  '/environments/:id/env-vars',
  checkAuth(),
  validateRequest(saveEnvSchema),
  ProjectController.saveEnvironmentVariables,
);
router.get('/github/repos', checkAuth(), ProjectController.listGithubRepos);
router.get('/github/branches', checkAuth(), ProjectController.listGithubBranches);
router.get('/github/build', checkAuth(), ProjectController.detectGithubBuild);
router.get('/github/install-url', checkAuth(), ProjectController.githubInstallUrl);
export const ProjectRoutes = router;
router.get('/projects/:id/env-compare', checkAuth(), ProjectController.compareEnvironments);
