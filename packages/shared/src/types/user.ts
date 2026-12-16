import type { Id } from './common';
import type { Plan } from './plan';

export type PlatformRole = 'USER' | 'ADMIN' | 'SUB_ADMIN';
export type UserStatus = 'ACTIVE' | 'SUSPENDED';

export interface User {
  id: Id;
}

export interface AuthUser {
  id: Id;
  githubId: string;
  name: string | null;
  email: string | null;
  avatar: string | null;
  platformRole: PlatformRole;
  status: UserStatus;
  plan: Plan;
  createdAt: string;
}