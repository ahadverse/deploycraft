import { z } from 'zod';
import { platformRoleSchema, userStatusSchema } from './enums';
import { dateTimeSchema, idSchema } from './fields';

export const planSchema = z.object({
  id: idSchema,
  name: z.string(),
  maxProjects: z.number().int(),
  buildMinutes: z.number().int(),
  bandwidthGb: z.number().int(),
  memoryMb: z.number().int(),
  cpu: z.number(),
});

export const authUserSchema = z.object({
  id: idSchema,
  githubId: z.string().nullable(),
  /** True when a Google account is linked. */
  googleConnected: z.boolean(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  avatar: z.string().nullable(),
  platformRole: platformRoleSchema,
  status: userStatusSchema,
  plan: planSchema,
  createdAt: dateTimeSchema,
  /** The admin viewing the app as this user (read-only), when one is. */
  impersonatedBy: z.object({ id: idSchema, name: z.string().nullable() }).optional(),
});
