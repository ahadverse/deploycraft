import { z } from 'zod';

export const platformRoleSchema = z.enum(['USER', 'ADMIN', 'SUB_ADMIN']);
export const userStatusSchema = z.enum(['ACTIVE', 'SUSPENDED']);

export const planSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  maxProjects: z.number().int(),
  buildMinutes: z.number().int(),
  bandwidthGb: z.number().int(),
  memoryMb: z.number().int(),
  cpu: z.number(),
});

export const authUserSchema = z.object({
  id: z.number().int(),
  githubId: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  avatar: z.string().nullable(),
  platformRole: platformRoleSchema,
  status: userStatusSchema,
  plan: planSchema,
  createdAt: z.string(),
});