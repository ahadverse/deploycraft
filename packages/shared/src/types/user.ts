import type { z } from 'zod';
import type { authUserSchema } from '../schemas/auth';
import type { platformRoleSchema, userStatusSchema } from '../schemas/enums';
import type { Id } from './common';

export type PlatformRole = z.infer<typeof platformRoleSchema>;
export type UserStatus = z.infer<typeof userStatusSchema>;

export interface User {
  id: Id;
}

export type AuthUser = z.infer<typeof authUserSchema>;
