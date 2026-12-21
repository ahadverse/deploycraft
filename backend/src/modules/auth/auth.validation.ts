import { z } from 'zod';

const OAuthCallbackZodSchema = z.object({
  code: z.string().min(1, 'Code is required'),
  state: z.string().min(1, 'State is required'),
});

export const AuthValidation = {
  OAuthCallbackZodSchema,
};
