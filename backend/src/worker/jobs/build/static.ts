// T12: how a static site is built. All of the user's code runs inside `docker build`, never here.

export const SITE_PORT = 8080;
export const HEALTH_PATH = '/_deploycraft/health';
const DEFAULT_NODE_VERSION = '24';

/** A mistake in the project's own settings or files: its message is shown to the user. */
export class BuildError extends Error {}

export interface BuildSettings {
  nodeVersion: string | null;
  installCommand: string | null;
  buildCommand: string | null;
  outputDirectory: string | null;
}

/** What the worker found in the project folder. */
export interface ProjectFiles {
  packageJson: { scripts?: { build?: string } } | null;
  pnpmLock: boolean;
  yarnLock: boolean;
  npmLock: boolean;
}

const SITE_CADDYFILE = `{
	admin off
	auto_https off
	persist_config off
}

:${SITE_PORT} {
	root * /srv
	encode zstd gzip
	handle ${HEALTH_PATH} {
		respond 200
	}
	handle {
		# Single page apps: an unknown path gets index.html.
		try_files {path} {path}/index.html /index.html
		file_server {
			hide .env .env.* .git
		}
	}
}
`;

/** A path inside the build container: relative, and unable to climb out. */
function outputPath(value: string): string {
  const path = value.replace(/^\.\//, '').replace(/\/+$/, '') || '.';
  const safe = /^[\w.@-]+(\/[\w.@-]+)*$/.test(path) && !path.split('/').includes('..');
  if (!safe) throw new BuildError(`Output directory "${value}" is not a folder inside the project`);
  return path;
}

const serve = (copy: string) => `FROM caddy:2.11-alpine
${copy}
COPY --from=deploycraft Caddyfile /etc/caddy/Caddyfile
ENV XDG_CONFIG_HOME=/tmp XDG_DATA_HOME=/tmp
USER 65534
EXPOSE ${SITE_PORT}
`;

// The commands go into script files: inside the Dockerfile a line break would add instructions.
const script = (lines: string[]) => ['#!/bin/sh', 'set -e', ...lines, ''].join('\n');
const LOAD_ENV = 'set -a; . /run/secrets/buildenv; set +a';
const SECRET = '--mount=type=secret,id=buildenv,required=true';

export interface StaticPlan {
  /** Whether there is anything to install and build, or only files to serve. */
  compiles: boolean;
  dockerfile: string;
  /** The files of the "deploycraft" build context, apart from the Dockerfile. */
  files: Record<string, string>;
}

export function planStaticBuild(settings: BuildSettings, found: ProjectFiles): StaticPlan {
  const { packageJson } = found;
  const compiles = Boolean(packageJson || settings.installCommand || settings.buildCommand);

  if (!compiles) {
    const output = outputPath(settings.outputDirectory ?? '.');
    return {
      compiles,
      dockerfile: serve(`COPY ${output} /srv`),
      files: { Caddyfile: SITE_CADDYFILE },
    };
  }

  const nodeVersion = settings.nodeVersion?.replace(/^v/, '') || DEFAULT_NODE_VERSION;
  if (!/^\d{1,2}(\.\d{1,3}){0,2}$/.test(nodeVersion)) {
    throw new BuildError(`Node version "${settings.nodeVersion}" is not a version number`);
  }
  const output = outputPath(settings.outputDirectory ?? 'dist');

  const manager = found.pnpmLock ? 'pnpm' : found.yarnLock ? 'yarn' : 'npm';
  const install =
    settings.installCommand ??
    (!packageJson
      ? ':'
      : manager === 'npm'
        ? found.npmLock
          ? 'npm ci'
          : 'npm install'
        : `${manager} install --frozen-lockfile`);
  const build =
    settings.buildCommand ?? (packageJson?.scripts?.build ? `${manager} run build` : ':');

  const corepack =
    manager === 'npm' ? [] : ['export COREPACK_ENABLE_DOWNLOAD_PROMPT=0', 'corepack enable'];

  return {
    compiles,
    dockerfile: `FROM node:${nodeVersion}-alpine AS install
WORKDIR /app
COPY . .
ARG CACHE_KEY
COPY --from=deploycraft install.sh build.sh /deploycraft/
RUN ${SECRET} sh /deploycraft/install.sh

FROM install AS build
RUN ${SECRET} sh /deploycraft/build.sh

${serve(`COPY --from=build /app/${output} /srv`)}`,
    files: {
      // corepack writes its shims into the image, so build.sh finds them too.
      'install.sh': script([...corepack, LOAD_ENV, install]),
      'build.sh': script(['export COREPACK_ENABLE_DOWNLOAD_PROMPT=0', LOAD_ENV, build]),
      Caddyfile: SITE_CADDYFILE,
    },
  };
}

/** The env file a build step loads. Single quotes keep every character of a value as it is. */
export function envFile(env: Record<string, string>): string {
  const lines = Object.entries(env).map(([key, value]) => {
    if (!/^[A-Za-z_]\w*$/.test(key)) throw new BuildError(`"${key}" is not a variable name`);
    return `${key}='${value.replaceAll("'", `'\\''`)}'`;
  });
  return ['# Build environment', ...lines, ''].join('\n');
}
