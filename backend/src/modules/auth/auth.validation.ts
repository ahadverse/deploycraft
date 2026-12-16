import { z } from 'zod';

const GithubCallbackZodSchema = z.object({
  code: z.string().min(1, 'Code is required'),
  state: z.string().min(1, 'State is required'),
});

export const AuthValidation = {
  GithubCallbackZodSchema,
};
