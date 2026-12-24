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
