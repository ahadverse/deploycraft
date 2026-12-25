import {
  adminLoginSchema,
  changeAdminPasswordSchema,
  createPlanSchema,
  createSubAdminSchema,
  suspendSchema,
  updatePlanSchema,
  updateSubAdminSchema,
} from '@deploycraft/shared';
import { Router } from 'express';
import { validateRequest } from '@/core/http/validate-request';
import { AdminController } from './admin.controller';
import { requireAdmin } from '@/modules/auth';

const router = Router();

// Admin sign-in: its own email and password, apart from the user login.
router.post('/admin/auth/login', validateRequest(adminLoginSchema), AdminController.login);
router.post('/admin/auth/logout', AdminController.logout);
router.post(
  '/admin/auth/password',
  requireAdmin(),
  validateRequest(changeAdminPasswordSchema),
  AdminController.changePassword,
);

// T43: who the caller is in the admin app (name, role and areas, for the sidebar).
router.get('/admin/me', requireAdmin(), AdminController.me);

// Platform totals and charts; every admin may see them.
router.get('/admin/dashboard', requireAdmin(), AdminController.dashboard);

// T28: users and projects.
router.get('/admin/users', requireAdmin('users'), AdminController.listUsers);
router.post(
  '/admin/users/:id/suspend',
  requireAdmin('users'),
  validateRequest(suspendSchema),
  AdminController.suspendUser,
);
router.post('/admin/users/:id/unsuspend', requireAdmin('users'), AdminController.unsuspendUser);
// "Log in as user": a one-minute link to the user app, read-only, recorded in the audit log.
router.post('/admin/users/:id/impersonate', requireAdmin('users'), AdminController.impersonateUser);
router.get('/admin/projects', requireAdmin('projects'), AdminController.listProjects);
router.post(
  '/admin/projects/:id/disable',
  requireAdmin('projects'),
  AdminController.disableProject,
);
router.post('/admin/projects/:id/enable', requireAdmin('projects'), AdminController.enableProject);
// Every user's deployments, under the projects area.
router.get('/admin/deployments', requireAdmin('projects'), AdminController.listDeployments);

// T43: sub-admins, super admins only.
router.get('/admin/sub-admins', requireAdmin('super'), AdminController.listSubAdmins);
router.post(
  '/admin/sub-admins',
  requireAdmin('super'),
  validateRequest(createSubAdminSchema),
  AdminController.createSubAdmin,
);
router.patch(
  '/admin/sub-admins/:userId',
  requireAdmin('super'),
  validateRequest(updateSubAdminSchema),
  AdminController.updateSubAdmin,
);
router.delete('/admin/sub-admins/:userId', requireAdmin('super'), AdminController.removeSubAdmin);

// T45: plans.
router.get('/admin/plans', requireAdmin('plans'), AdminController.listPlans);
router.post(
  '/admin/plans',
  requireAdmin('plans'),
  validateRequest(createPlanSchema),
  AdminController.createPlan,
);
router.patch(
  '/admin/plans/:id',
  requireAdmin('plans'),
  validateRequest(updatePlanSchema),
  AdminController.updatePlan,
);
router.delete('/admin/plans/:id', requireAdmin('plans'), AdminController.deletePlan);

// T57: system health and abuse reports.
router.get('/admin/system/health', requireAdmin('system'), AdminController.systemHealth);
router.get('/admin/reports', requireAdmin('reports'), AdminController.listReports);
// The note is optional, so the body may be empty: the controller reads it.
router.post('/admin/reports/:id/resolve', requireAdmin('reports'), AdminController.resolveReport);
router.post('/admin/reports/:id/dismiss', requireAdmin('reports'), AdminController.dismissReport);

export const AdminRoutes = router;
