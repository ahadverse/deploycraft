import type { Deployment } from './deployment';
import type { PlatformRole, UserStatus } from './user';

// T28: what the admin API sends back.
export interface AdminUserRow {
  id: number;
  name: string | null;
  email: string | null;
  avatar: string | null;
  platformRole: PlatformRole;
  status: UserStatus;
  suspendedReason: string | null;
  createdAt: string;
  plan: { id: number; name: string };
}

/** The signed-in admin, from the admin login (separate from the user login). */
export interface AdminSession {
  id: number;
  name: string | null;
  email: string;
  role: 'SUPER_ADMIN' | 'SUB_ADMIN';
  permissions: string[];
}

export interface AdminProjectRow {
  id: number;
  name: string;
  slug: string;
  repoFullName: string;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
  user: { id: number; name: string | null; email: string | null };
}

/** One deployment in the admin list of every user's deployments. */
export interface AdminDeploymentRow {
  id: number;
  status: Deployment['status'];
  trigger: Deployment['trigger'];
  branch: string;
  commitSha: string;
  commitMessage: string | null;
  errorMessage: string | null;
  url: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  environment: { id: number; name: string };
  project: {
    id: number;
    name: string;
    slug: string;
    user: { id: number; name: string | null; email: string | null };
  };
}

/** T43: a sub-admin account and the admin areas it may use. */
export interface AdminSubAdminRow {
  id: number;
  name: string | null;
  email: string | null;
  status: UserStatus;
  permissions: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

/** T45: a plan and how many users are on it. */
export interface AdminPlanRow {
  id: number;
  name: string;
  maxProjects: number;
  buildMinutes: number;
  bandwidthGb: number;
  memoryMb: number;
  cpu: number;
  users: number;
  createdAt: string;
}

/** T57: live state of the database, Redis and the job queues. */
export interface AdminSystemHealth {
  checkedAt: string;
  database: { up: boolean; latencyMs: number | null; error?: string };
  redis: { up: boolean; latencyMs: number | null; error?: string };
  queues: { name: string; waiting: number; active: number; failed: number; delayed: number }[];
}

/** T57: an abuse report with its project, the reported user and who decided it. */
export interface AdminReportRow {
  id: number;
  reporterEmail: string;
  reason: string;
  details: string | null;
  status: 'PENDING' | 'RESOLVED' | 'DISMISSED';
  note: string | null;
  resolvedAt: string | null;
  createdAt: string;
  project: { id: number; name: string; slug: string; status: 'ACTIVE' | 'SUSPENDED' };
  user: { id: number; name: string | null; email: string | null } | null;
  resolvedBy: { id: number; name: string | null } | null;
}

/** One day of the admin dashboard (UTC), oldest first. */
export interface AdminDashboardDay {
  date: string;
  signups: number;
  projects: number;
  succeeded: number;
  failed: number;
  /** Queued, building, cancelled or rolled back. */
  other: number;
}

/** The admin dashboard: totals, a daily series and breakdowns for the chosen window. */
export interface AdminDashboard {
  days: number;
  since: string;
  users: { total: number; active: number; suspended: number; new: number; previousNew: number };
  projects: { total: number; active: number; disabled: number; new: number; previousNew: number };
  deployments: {
    total: number;
    previousTotal: number;
    succeeded: number;
    failed: number;
    inProgress: number;
    /** Succeeded out of finished (succeeded + failed), 0 to 1; null when none finished. */
    successRate: number | null;
  };
  pendingReports: number;
  openIncidents: number;
  daily: AdminDashboardDay[];
  deploymentsByStatus: { status: Deployment['status']; count: number }[];
  usersByPlan: { planId: number; plan: string; count: number }[];
  topProjects: { id: number; name: string; owner: string; deployments: number; failed: number }[];
}
