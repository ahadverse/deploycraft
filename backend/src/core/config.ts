import './load-env';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
});

const result = schema.safeParse(process.env);

if (!result.success) {
  console.error(`\nInvalid environment (check backend/.env):\n${z.prettifyError(result.error)}\n`);
  process.exit(1);
}

export const config = result.data;
