import './load-env';
import { z } from 'zod';

// Optional integration settings: an empty value in .env means "not set".
const optional = z.preprocess((v) => (v === '' ? undefined : v), z.string().optional());

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),

  // Auth (T05)
  JWT_SECRET: z.string().min(32),
  GITHUB_CLIENT_ID: z.string().min(1),
  GITHUB_CLIENT_SECRET: z.string().min(1),
  GITHUB_CALLBACK_URL: z.url(),
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  GOOGLE_CALLBACK_URL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.url().optional(),
  ),
  FRONTEND_URL: z.url(),

  // Queue (T08)
  REDIS_URL: z.url({ protocol: /^rediss?$/ }).default('redis://localhost:6379'),
  LOKI_URL: z.url().default('http://localhost:3100'),
  CADDY_ADMIN_URL: optional,
  CADDY_INGRESS_NETWORK: optional,
  APP_BASE_URL: z.url().default('http://localhost'),

  // GitHub App (T08). Not the OAuth App above. Without these, only the App features fail.
  GITHUB_APP_ID: optional,
  GITHUB_APP_PRIVATE_KEY: optional,
  GITHUB_WEBHOOK_SECRET: optional,

  // Env var encryption (T10): a file that holds the key, so the key itself is never in .env.
  SECRETS_KEY_FILE: optional,

  // Build worker (T12): the registry it pushes to, as the Docker daemon sees it.
  REGISTRY_URL: z.string().min(1).default('localhost:5000'),
  // Its container, to delete the images of a deleted project.
  REGISTRY_CONTAINER: z.string().min(1).default('deploycraft-registry-1'),

  // Routing (T13): a site is served at <project-slug>.<APPS_DOMAIN>.
  APPS_DOMAIN: z.hostname().default('localhost'),
  APPS_SCHEME: z.enum(['http', 'https']).default('http'),
  APPS_NETWORK: z.string().min(1).default('deploycraft-apps'),
  CADDY_CONTAINER: z.string().min(1).default('deploycraft-caddy-1'),
  CADDY_SITES_DIR: z.string().min(1).default('../infra/caddy/sites'),
  // Where Caddy writes down the visits to the sites, for usage metering (T54).
  CADDY_LOGS_DIR: z.string().min(1).default('../infra/caddy/logs'),

  // Custom domains (T50): an apex domain needs an A record to this address.
  SERVER_IP: z.preprocess((v) => (v === '' ? undefined : v), z.ipv4().optional()),
});

const result = schema.safeParse(process.env);

if (!result.success) {
  console.error(`\nInvalid environment (check backend/.env):\n${z.prettifyError(result.error)}\n`);
  process.exit(1);
}

export const config = result.data;
