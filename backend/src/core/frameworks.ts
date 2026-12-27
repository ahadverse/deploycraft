// What a repository is built with, read from its files. The New project page shows it, and the
// build worker uses it for every setting the user left blank, so both always agree.

export interface PackageJson {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  engines?: { node?: string };
}

export interface RepoFiles {
  packageJson: PackageJson | null;
  pnpmLock: boolean;
  yarnLock: boolean;
  npmLock: boolean;
  /** The text of next.config.*, which says when Next.js only writes static files. */
  nextConfig?: string | null;
}

export interface BuildPlan {
  framework: string | null;
  /** "server" keeps a Node process running; "static" serves files. */
  kind: 'server' | 'static';
  packageManager: 'npm' | 'pnpm' | 'yarn';
  nodeVersion: string;
  installCommand: string | null;
  buildCommand: string | null;
  /** Only for a server. */
  startCommand: string | null;
  /** Only for static files. */
  outputDirectory: string | null;
}

const DEFAULT_NODE_VERSION = '24';

type Framework = { name: string; uses: string } & ({ output: string } | { start: string });

// The first match wins: a Next.js or Astro project often has Vite or Express in it too.
const FRAMEWORKS: Framework[] = [
  { name: 'Next.js', uses: 'next', start: 'node_modules/.bin/next start' },
  { name: 'Nuxt', uses: 'nuxt', start: 'node .output/server/index.mjs' },
  { name: 'NestJS', uses: '@nestjs/core', start: 'node dist/main' },
  {
    name: 'Remix',
    uses: '@remix-run/serve',
    start: 'node_modules/.bin/remix-serve build/index.js',
  },
  { name: 'Astro', uses: 'astro', output: 'dist' },
  { name: 'Gatsby', uses: 'gatsby', output: 'public' },
  { name: 'Docusaurus', uses: '@docusaurus/core', output: 'build' },
  { name: 'Create React App', uses: 'react-scripts', output: 'build' },
  { name: 'Vue CLI', uses: '@vue/cli-service', output: 'dist' },
  { name: 'Vite', uses: 'vite', output: 'dist' },
];
const SERVER_LIBRARIES = { express: 'Express', fastify: 'Fastify', koa: 'Koa', hono: 'Hono' };

/** An API: its "/" has no page worth a picture. */
export const isBackend = (framework: string | null) =>
  ['NestJS', ...Object.values(SERVER_LIBRARIES)].includes(framework ?? '');

export function detectBuild(files: RepoFiles): BuildPlan {
  const { packageJson } = files;
  const packageManager = files.pnpmLock ? 'pnpm' : files.yarnLock ? 'yarn' : 'npm';
  const base = {
    packageManager,
    nodeVersion: DEFAULT_NODE_VERSION,
    installCommand: null,
    buildCommand: null,
    startCommand: null,
  } as const;
  if (!packageJson) {
    return { ...base, framework: null, kind: 'static', outputDirectory: '.' };
  }

  const scripts = packageJson.scripts ?? {};
  const uses = { ...packageJson.devDependencies, ...packageJson.dependencies };
  const asked = Number(/^\D*(\d{2})\b/.exec(packageJson.engines?.node ?? '')?.[1]);
  const plan = {
    ...base,
    // An exact major that is still supported; ">=18" and the like run on the default.
    nodeVersion:
      asked >= 20 && !/[<>]/.test(packageJson.engines?.node ?? '')
        ? String(asked)
        : DEFAULT_NODE_VERSION,
    installCommand:
      packageManager !== 'npm'
        ? `${packageManager} install --frozen-lockfile`
        : files.npmLock
          ? 'npm ci'
          : 'npm install',
    buildCommand: scripts.build ? `${packageManager} run build` : null,
  };
  const startCommand = scripts.start ? 'npm run start' : null;

  const found = FRAMEWORKS.find((framework) => framework.uses in uses);
  if (found && 'output' in found) {
    return { ...plan, framework: found.name, kind: 'static', outputDirectory: found.output };
  }
  if (found) {
    if (found.uses === 'next' && /output\s*:\s*['"]export['"]/.test(files.nextConfig ?? '')) {
      return { ...plan, framework: 'Next.js (static)', kind: 'static', outputDirectory: 'out' };
    }
    return {
      ...plan,
      framework: found.name,
      kind: 'server',
      startCommand: startCommand ?? found.start,
      outputDirectory: null,
    };
  }
  const library = Object.entries(SERVER_LIBRARIES).find(([name]) => name in uses);
  if (library && startCommand) {
    return { ...plan, framework: library[1], kind: 'server', startCommand, outputDirectory: null };
  }
  return { ...plan, framework: null, kind: 'static', outputDirectory: 'dist' };
}
