import type { PlatformRole, UserStatus } from '@/generated/prisma/enums';

export type JwtPayload = {
  userId: number;
  role: PlatformRole;
};

export type AuthUser = {
  id: number;
  githubId: string;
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
};

export type IRequestUser = {
  userId: number;
  role: PlatformRole;
};