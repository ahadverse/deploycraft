import {
  adminListQuerySchema,
  adminLoginSchema,
  changeAdminPasswordSchema,
  createPlanSchema,
  createSubAdminSchema,
  idSchema,
  reportListQuerySchema,
  reportNoteSchema,
  suspendSchema,
  updatePlanSchema,
  updateSubAdminSchema,
} from '@deploycraft/shared';
import type { Request, Response } from 'express';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { sendCreated, sendNoContent, sendPaginated, sendSuccess } from '@/core/http/api-response';
import { catchAsync } from '@/core/http/catch-async';
import { AdminAccessService } from './admin-access.service';
import { AdminAuthService } from './admin-auth.service';
import { AdminOpsService } from './admin-ops.service';
import { ADMIN_COOKIE, adminCookieOptions, clearAdminCookie } from '@/modules/auth';
import { AdminService } from './admin.service';

export function adminContext(req: Request) {
  if (!req.user) throw unauthorized();
  const id = idSchema.max(2_147_483_647).safeParse(Number(req.params.id ?? req.params.userId));
  return { admin: req.user, id: id.success ? id.data : undefined };
}

export const requireId = (id: number | undefined) => {
  if (id === undefined) throw badRequest('Invalid id');
  return id;
};

const parseList = (req: Request) => {
  const query = adminListQuerySchema.safeParse(req.query);
  if (!query.success) throw badRequest('Invalid query', query.error.issues);
  return query.data;
};

const listUsers = catchAsync(async (req: Request, res: Response) => {
  const query = parseList(req);
  const { items, total } = await AdminService.listUsers(query);
  sendPaginated(res, items, query, total);
});

const suspendUser = catchAsync(async (req: Request, res: Response) => {
  const { admin, id } = adminContext(req);
  const { reason } = suspendSchema.parse(req.body);
  sendSuccess(res, await AdminService.suspendUser(requireId(id), admin, reason), 'User suspended');
});

const unsuspendUser = catchAsync(async (req: Request, res: Response) => {
  const { admin, id } = adminContext(req);
  sendSuccess(res, await AdminService.unsuspendUser(requireId(id), admin), 'User unsuspended');
});

const listProjects = catchAsync(async (req: Request, res: Response) => {
  const query = parseList(req);
  const { items, total } = await AdminService.listProjects(query);
  sendPaginated(res, items, query, total);
});

const disableProject = catchAsync(async (req: Request, res: Response) => {
  const { id } = adminContext(req);
  sendSuccess(res, await AdminService.disableProject(requireId(id)), 'Project disabled');
});

const enableProject = catchAsync(async (req: Request, res: Response) => {
  const { id } = adminContext(req);
  sendSuccess(res, await AdminService.enableProject(requireId(id)), 'Project enabled');
});

// Admin sign-in, separate from the user login.
const login = catchAsync(async (req: Request, res: Response) => {
  const { email, password } = adminLoginSchema.parse(req.body);
  const { token, admin } = await AdminAuthService.login(email, password);
  res.cookie(ADMIN_COOKIE, token, adminCookieOptions);
  sendSuccess(res, admin, 'Signed in');
});

const logout = catchAsync(async (_req: Request, res: Response) => {
  clearAdminCookie(res);
  sendNoContent(res);
});

const changePassword = catchAsync(async (req: Request, res: Response) => {
  const { admin } = adminContext(req);
  const { currentPassword, newPassword } = changeAdminPasswordSchema.parse(req.body);
  const token = await AdminAuthService.changePassword(admin.userId, currentPassword, newPassword);
  res.cookie(ADMIN_COOKIE, token, adminCookieOptions);
  sendNoContent(res);
});

// T43: who the caller is in the admin app (name, role and areas, for the sidebar).
const me = catchAsync(async (req: Request, res: Response) => {
  const { admin } = adminContext(req);
  sendSuccess(res, await AdminAuthService.me(admin.userId));
});

const listSubAdmins = catchAsync(async (_req: Request, res: Response) => {
  sendSuccess(res, await AdminAccessService.listSubAdmins());
});

const createSubAdmin = catchAsync(async (req: Request, res: Response) => {
  sendCreated(res, await AdminAccessService.createSubAdmin(createSubAdminSchema.parse(req.body)));
});

const updateSubAdmin = catchAsync(async (req: Request, res: Response) => {
  const { id } = adminContext(req);
  const data = updateSubAdminSchema.parse(req.body);
  sendSuccess(res, await AdminAccessService.updateSubAdmin(requireId(id), data));
});

const removeSubAdmin = catchAsync(async (req: Request, res: Response) => {
  const { id } = adminContext(req);
  await AdminAccessService.removeSubAdmin(requireId(id));
  sendNoContent(res);
});

// T45
const listPlans = catchAsync(async (_req: Request, res: Response) => {
  sendSuccess(res, await AdminAccessService.listPlans());
});

const createPlan = catchAsync(async (req: Request, res: Response) => {
  sendCreated(res, await AdminAccessService.createPlan(createPlanSchema.parse(req.body)));
});

const updatePlan = catchAsync(async (req: Request, res: Response) => {
  const { id } = adminContext(req);
  const data = updatePlanSchema.parse(req.body);
  sendSuccess(res, await AdminAccessService.updatePlan(requireId(id), data));
});

const deletePlan = catchAsync(async (req: Request, res: Response) => {
  const { id } = adminContext(req);
  await AdminAccessService.deletePlan(requireId(id));
  sendNoContent(res);
});

// T57
const systemHealth = catchAsync(async (_req: Request, res: Response) => {
  sendSuccess(res, await AdminOpsService.systemHealth());
});

const listReports = catchAsync(async (req: Request, res: Response) => {
  const query = reportListQuerySchema.safeParse(req.query);
  if (!query.success) throw badRequest('Invalid query', query.error.issues);
  const { items, total } = await AdminOpsService.listReports(query.data);
  sendPaginated(res, items, query.data, total);
});

const decide = (status: 'RESOLVED' | 'DISMISSED') =>
  catchAsync(async (req: Request, res: Response) => {
    const { admin, id } = adminContext(req);
    const body = reportNoteSchema.safeParse(req.body ?? {});
    if (!body.success) throw badRequest('Validation failed', body.error.issues);
    const { note } = body.data;
    const report = await AdminOpsService.decideReport(requireId(id), admin, status, note);
    sendSuccess(res, report, status === 'RESOLVED' ? 'Report resolved' : 'Report dismissed');
  });

export const AdminController = {
  systemHealth,
  listReports,
  resolveReport: decide('RESOLVED'),
  dismissReport: decide('DISMISSED'),
  login,
  logout,
  changePassword,
  me,
  listSubAdmins,
  createSubAdmin,
  updateSubAdmin,
  removeSubAdmin,
  listPlans,
  createPlan,
  updatePlan,
  deletePlan,
  listUsers,
  suspendUser,
  unsuspendUser,
  listProjects,
  disableProject,
  enableProject,
};
