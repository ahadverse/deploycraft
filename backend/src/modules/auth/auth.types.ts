export type JwtPayload = {
  userId: number;
  role: string;
};

export type AuthUser = {
  id: number;
  githubId: string;
  name: string | null;
  email: string | null;
  avatar: string | null;
  platformRole: string;
  status: string;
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
  role: string;
};