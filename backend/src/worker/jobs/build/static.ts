// T12: how a project is built and served. The user's code runs inside Docker, never here.
import { detectBuild, type RepoFiles } from '@/core/frameworks';

export const SITE_PORT = 8080;
export const HEALTH_PATH = '/_deploycraft/health';

/** A mistake in the project's own settings or files: its message is shown to the user. */
export class BuildError extends Error {}

export interface BuildSettings {
  nodeVersion: string | null;
  installCommand: string | null;
  buildCommand: string | null;
  outputDirectory: string | null;
}

export type ProjectFiles = RepoFiles;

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

const serve = (name: string, copy: string) => `FROM caddy:2.11-alpine AS ${name}-site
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

export interface SitePlan {
  /** A server keeps a Node process running; a static site is files behind Caddy. */
  kind: 'server' | 'static';
  framework: string | null;
  /** Whether there is anything to install and build, or only files to serve. */
  compiles: boolean;
  dockerfile: string;
  /** The files of the "deploycraft" build context, apart from the Dockerfile. */
  files: Record<string, string>;
}

// The project's variables arrive encoded, because Docker's own --env-file has no line breaks.
// The port comes last: a PORT among the variables must not move the server away from the proxy.
const startScript = (start: string) =>
  script([
    'set -a; eval "$(printf %s "$DEPLOYCRAFT_ENV" | base64 -d)"; set +a',
    'unset DEPLOYCRAFT_ENV',
    `export NODE_ENV=production PORT=${SITE_PORT} HOST=0.0.0.0 HOSTNAME=0.0.0.0`,
    `exec ${start}`,
  ]);

/**
 * What a blank setting becomes is decided by detectBuild, the same as on the New project page.
 *
 * `name` (project-7) is in every stage and command, because that is all Docker's build cache keeps
 * of where a layer came from: it is how a deleted project's cache is found (jobs/remove).
 */
export function planBuild(settings: BuildSettings, found: ProjectFiles, name: string): SitePlan {
  const detected = detectBuild(found);
  const { framework } = detected;
  const compiles = Boolean(
    found.packageJson || settings.installCommand || settings.buildCommand,
  );

  if (!compiles) {
    const output = outputPath(settings.outputDirectory ?? '.');
    return {
      kind: 'static',
      framework,
      compiles,
      dockerfile: serve(name, `COPY ${output} /srv`),
      files: { Caddyfile: SITE_CADDYFILE },
    };
  }

  const nodeVersion = settings.nodeVersion?.replace(/^v/, '') || detected.nodeVersion;
  if (!/^\d{1,2}(\.\d{1,3}){0,2}$/.test(nodeVersion)) {
    throw new BuildError(`Node version "${settings.nodeVersion}" is not a version number`);
  }
  const install = settings.installCommand ?? detected.installCommand ?? ':';
  const build = settings.buildCommand ?? detected.buildCommand ?? ':';
  const corepack =
    detected.packageManager === 'npm'
      ? []
      : ['export COREPACK_ENABLE_DOWNLOAD_PROMPT=0', 'corepack enable'];

  const compile = `FROM node:${nodeVersion}-alpine AS ${name}-install
WORKDIR /app
COPY . .
ARG CACHE_ID
COPY --from=deploycraft install.sh build.sh /deploycraft/
RUN ${SECRET} : ${name}-install && sh /deploycraft/install.sh

FROM ${name}-install AS ${name}-build
RUN ${SECRET} : ${name}-build && sh /deploycraft/build.sh
`;
  const files = {
    // corepack writes its shims into the image, so build.sh finds them too.
    'install.sh': script([...corepack, LOAD_ENV, install]),
    'build.sh': script(['export COREPACK_ENABLE_DOWNLOAD_PROMPT=0', LOAD_ENV, build]),
  };

  // An output directory in the settings asks for files, whatever the framework can do.
  if (detected.kind === 'server' && detected.startCommand && !settings.outputDirectory) {
    return {
      kind: 'server',
      framework,
      compiles,
      dockerfile: `${compile}
FROM node:${nodeVersion}-alpine AS ${name}-site
WORKDIR /app
RUN : ${name}-site && chown node:node /app
COPY --from=${name}-build --chown=node:node /app /app
COPY --from=deploycraft start.sh /deploycraft/
USER node
EXPOSE ${SITE_PORT}
CMD ["sh", "/deploycraft/start.sh"]
`,
      files: { ...files, 'start.sh': startScript(detected.startCommand) },
    };
  }

  const output = outputPath(settings.outputDirectory ?? detected.outputDirectory ?? 'dist');
  return {
    kind: 'static',
    framework,
    compiles,
    dockerfile: `${compile}
${serve(name, `COPY --from=${name}-build /app/${output} /srv`)}`,
    files: { ...files, Caddyfile: SITE_CADDYFILE },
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
