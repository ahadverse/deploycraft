import type { JwtPayload } from '@/core/jwt';
import type { PlatformRole, UserStatus } from '@/generated/prisma/enums';

export type { JwtPayload };

export type AuthUser = {
  id: number;
  githubId: string | null;
  googleConnected: boolean;
  name: string | null;
  email: string | null;
  avatar: string | null;
  platformRole: PlatformRole;
  status: UserStatus;
  plan: {
    id: number;
    name: string;
    maxProjects: number;
    buildMinutes: number;
    bandwidthGb: number;
    memoryMb: number;
    cpu: number;
  };
  createdAt: Date;
  /** The admin viewing the app as this user, when one is. */
  impersonatedBy?: { id: number; name: string | null };
};

export type IRequestUser = JwtPayload;
