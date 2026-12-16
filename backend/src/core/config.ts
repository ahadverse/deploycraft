import './load-env';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),

  // Auth (T05)
  JWT_SECRET: z.string().min(32),
  GITHUB_CLIENT_ID: z.string().min(1),
  GITHUB_CLIENT_SECRET: z.string().min(1),
  GITHUB_CALLBACK_URL: z.url(),
  FRONTEND_URL: z.url(),
});

const result = schema.safeParse(process.env);

if (!result.success) {
  console.error(`\nInvalid environment (check backend/.env):\n${z.prettifyError(result.error)}\n`);
  process.exit(1);
}

export const config = result.data;