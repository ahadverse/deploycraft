import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { config } from '@/core/config';

const execFileAsync = promisify(execFile);
const ROUTER_IMAGE = 'nginx:1.30.9-alpine';
const GATEWAY_HEALTH_TIMEOUT_MS = 30_000;

function dockerEnvironment(): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    DOCKER_HOST: process.env.DOCKER_HOST,
    DOCKER_TLS_VERIFY: process.env.DOCKER_TLS_VERIFY,
    DOCKER_CERT_PATH: process.env.DOCKER_CERT_PATH,
    DOCKER_CONFIG: process.env.DOCKER_CONFIG,
  };
}

async function docker(args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('docker', args, {
    env: dockerEnvironment(),
    maxBuffer: 1024 * 1024,
  });
  return stdout.trim();
}

function safeProjectSlug(projectSlug: string): string {
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(projectSlug)) {
    throw new Error('Project slug cannot be used as an app route');
  }
  return projectSlug;
}

export function appPath(projectSlug: string, environmentId: number): string {
  return `/apps/${safeProjectSlug(projectSlug)}/env-${environmentId}`;
}

export function deploymentUrl(projectSlug: string, environmentId: number): string {
  return new URL(`${appPath(projectSlug, environmentId)}/`, config.APP_BASE_URL).toString();
}

export function caddyRoutingEnabled(): boolean {
  return Boolean(config.CADDY_ADMIN_URL && config.CADDY_INGRESS_NETWORK);
}

function adminEndpoint(path: string): string {
  if (!config.CADDY_ADMIN_URL) throw new Error('CADDY_ADMIN_URL is not configured');
  return `${config.CADDY_ADMIN_URL.replace(/\/+$/, '')}${path}`;
}

async function caddyRequest(path: string, method = 'GET', body?: unknown): Promise<Response> {
  return fetch(adminEndpoint(path), {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

function routerName(deploymentId: number): string {
  return `deploycraft-router-${deploymentId}`;
}

function routerNginxConfig(deploymentId: number, prefix: string, port: number): string {
  const appName = `deploycraft-deployment-${deploymentId}`;
  return `worker_processes auto;
pid /tmp/nginx.pid;
error_log /dev/stderr warn;
events { worker_connections 256; }
http {
  access_log /dev/stdout;
  client_max_body_size 100m;
  client_body_temp_path /tmp/client_body;
  proxy_temp_path /tmp/proxy_temp;
  resolver 127.0.0.11 ipv6=off valid=5s;
  map $http_upgrade $connection_upgrade { default upgrade; '' close; }
  server {
    listen 8080;
    location = /__deploycraft_router_health { return 200 'ok'; }
    location / {
      set $upstream ${appName}:${port};
      proxy_pass http://$upstream;
      proxy_http_version 1.1;
      proxy_set_header Host $host;
      proxy_set_header X-Real-IP $remote_addr;
      proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header X-Forwarded-Proto $scheme;
      proxy_set_header X-Forwarded-Prefix "${prefix}";
      proxy_set_header Upgrade $http_upgrade;
      proxy_set_header Connection $connection_upgrade;
      proxy_read_timeout 3600s;
      proxy_send_timeout 3600s;
    }
  }
}
`;
}

async function containerHealth(name: string): Promise<string | undefined> {
  try {
    return await docker([
      'inspect',
      '--format',
      '{{if .State.Health}}{{.State.Health.Status}}{{else}}missing{{end}}',
      name,
    ]);
  } catch {
    return undefined;
  }
}

async function waitForGateway(name: string): Promise<void> {
  const deadline = Date.now() + GATEWAY_HEALTH_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const health = await containerHealth(name);
    if (health === 'healthy') return;
    if (health === 'unhealthy' || health === 'missing' || health === undefined) {
      throw new Error(`App routing gateway did not start (${health ?? 'container unavailable'})`);
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error('App routing gateway health check timed out');
}

async function connectIngressNetwork(name: string): Promise<void> {
  const network = config.CADDY_INGRESS_NETWORK;
  if (!network) throw new Error('CADDY_INGRESS_NETWORK is not configured');
  try {
    await docker(['network', 'connect', network, name]);
  } catch (error) {
    if (!(error instanceof Error) || !/already exists in network/i.test(error.message)) throw error;
  }
}

export async function ensureDeploymentGateway(input: {
  deploymentId: number;
  userNetwork: string;
  projectSlug: string;
  environmentId: number;
  port: number;
}): Promise<string> {
  if (!caddyRoutingEnabled()) return '';
  const { deploymentId, userNetwork, projectSlug, environmentId, port } = input;
  const name = routerName(deploymentId);
  const prefix = appPath(projectSlug, environmentId);
  const existing = await containerHealth(name);
  if (existing === 'healthy') {
    await connectIngressNetwork(name);
    return name;
  }
  if (existing !== undefined) {
    try {
      await docker(['rm', '--force', name]);
    } catch {
      // The name is already absent.
    }
  }

  const nginxConfig = routerNginxConfig(deploymentId, prefix, port);
  const command = `mkdir -p /tmp/client_body /tmp/proxy_temp && cat > /tmp/nginx.conf <<'DEPLOYCRAFT_NGINX'\n${nginxConfig}DEPLOYCRAFT_NGINX\nexec nginx -c /tmp/nginx.conf -g 'daemon off;'`;
  await docker([
    'run',
    '--detach',
    '--name',
    name,
    '--restart',
    'unless-stopped',
    '--label',
    `com.deploycraft.deployment-id=${deploymentId}`,
    '--network',
    userNetwork,
    '--user',
    '101:101',
    '--cpus',
    '0.25',
    '--memory',
    '128m',
    '--memory-swap',
    '128m',
    '--pids-limit',
    '64',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges:true',
    '--read-only',
    '--tmpfs',
    '/tmp:rw,noexec,nosuid,size=128m',
    '--health-cmd',
    'wget -qO /dev/null http://127.0.0.1:8080/__deploycraft_router_health',
    '--health-interval',
    '5s',
    '--health-timeout',
    '2s',
    '--health-retries',
    '6',
    '--health-start-period',
    '5s',
    '--entrypoint',
    'sh',
    ROUTER_IMAGE,
    '-c',
    command,
  ]);

  try {
    await connectIngressNetwork(name);
    await waitForGateway(name);
  } catch (error) {
    try {
      await docker(['rm', '--force', name]);
    } catch {
      // Best effort cleanup for an unusable gateway.
    }
    throw error;
  }
  return name;
}

async function routeServerName(): Promise<string> {
  const response = await caddyRequest('/config/apps/http/servers');
  if (!response.ok)
    throw new Error(`Caddy Admin API could not list servers (HTTP ${response.status})`);
  const servers = (await response.json()) as Record<string, { listen?: string[] }>;
  const server = Object.entries(servers).find(([, value]) =>
    value.listen?.some((address) => address === ':8081' || address.endsWith(':8081')),
  );
  if (!server) throw new Error('Caddy app-router server on :8081 was not found');
  return server[0];
}

function caddyRoute(environmentId: number, projectSlug: string, deploymentId: number) {
  const prefix = appPath(projectSlug, environmentId);
  return {
    '@id': `deploycraft-environment-${environmentId}`,
    match: [{ path: [prefix, `${prefix}/*`] }],
    handle: [
      { handler: 'rewrite', strip_path_prefix: prefix },
      {
        handler: 'reverse_proxy',
        upstreams: [{ dial: `${routerName(deploymentId)}:8080` }],
      },
    ],
  };
}

export async function switchCaddyRoute(
  environmentId: number,
  projectSlug: string,
  deploymentId: number,
): Promise<void> {
  if (!caddyRoutingEnabled()) return;
  const id = `deploycraft-environment-${environmentId}`;
  const route = caddyRoute(environmentId, projectSlug, deploymentId);
  const existing = await caddyRequest(`/id/${encodeURIComponent(id)}`);
  if (existing.ok) {
    const updated = await caddyRequest(`/id/${encodeURIComponent(id)}`, 'PUT', route);
    if (!updated.ok) throw new Error(`Caddy route update failed (HTTP ${updated.status})`);
    return;
  }
  if (existing.status !== 404)
    throw new Error(`Caddy route lookup failed (HTTP ${existing.status})`);

  const serverName = await routeServerName();
  const created = await caddyRequest(
    `/config/apps/http/servers/${encodeURIComponent(serverName)}/routes`,
    'POST',
    route,
  );
  if (!created.ok) {
    // Another build may have created the same environment route concurrently.
    const raced = await caddyRequest(`/id/${encodeURIComponent(id)}`, 'GET');
    if (!raced.ok) throw new Error(`Caddy route creation failed (HTTP ${created.status})`);
    const updated = await caddyRequest(`/id/${encodeURIComponent(id)}`, 'PUT', route);
    if (!updated.ok) throw new Error(`Caddy route update failed (HTTP ${updated.status})`);
  }
}

export async function removeCaddyRoute(environmentId: number): Promise<void> {
  if (!caddyRoutingEnabled()) return;
  const response = await caddyRequest(
    `/id/${encodeURIComponent(`deploycraft-environment-${environmentId}`)}`,
    'DELETE',
  );
  if (!response.ok && response.status !== 404) {
    throw new Error(`Caddy route removal failed (HTTP ${response.status})`);
  }
}

export async function removeStaleCaddyRoutes(
  activeEnvironmentIds: ReadonlySet<number>,
): Promise<void> {
  if (!caddyRoutingEnabled()) return;
  const serverName = await routeServerName();
  const response = await caddyRequest(
    `/config/apps/http/servers/${encodeURIComponent(serverName)}/routes`,
  );
  if (!response.ok) throw new Error(`Caddy route list failed (HTTP ${response.status})`);
  const routes = (await response.json()) as Array<{ '@id'?: string }>;
  for (const route of routes) {
    const match = /^deploycraft-environment-(\d+)$/.exec(route['@id'] ?? '');
    if (match && !activeEnvironmentIds.has(Number(match[1]))) {
      await removeCaddyRoute(Number(match[1]));
    }
  }
}
