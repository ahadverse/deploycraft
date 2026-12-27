import { randomBytes } from 'node:crypto';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { badRequest, conflict, notFound } from '@/core/errors/app-error';
import { assertOwnership, type IRequestUser } from '@/modules/auth';
import { checkRecords, requiredRecords, type Resolver } from './domains.dns';
import { isApex, normalizeHostname } from './domains.validation';

// T50: custom domains of a project.

const domainSelect = {
  id: true,
  projectId: true,
  environmentId: true,
  hostname: true,
  redirectTo: true,
  verifyToken: true,
  verifiedAt: true,
  sslStatus: true,
  createdAt: true,
  environment: { select: { name: true } },
  project: { select: { slug: true, userId: true } },
} as const;

type Row = {
  id: number;
  projectId: number;
  environmentId: number | null;
  hostname: string;
  redirectTo: string | null;
  verifyToken: string | null;
  verifiedAt: Date | null;
  sslStatus: string;
  createdAt: Date;
  environment: { name: string } | null;
  project: { slug: string; userId: number };
};

const recordsOf = (row: Row) =>
  requiredRecords({
    hostname: row.hostname,
    verifyToken: row.verifyToken ?? '',
    cnameTarget: `${row.project.slug}.${config.APPS_DOMAIN}`,
    serverIp: config.SERVER_IP,
    apex: isApex(row.hostname),
  });

/** What the API sends: the domain, its status and the DNS records it needs. */
const present = (row: Row) => ({
  id: row.id,
  projectId: row.projectId,
  environmentId: row.environmentId,
  environment: row.environment,
  hostname: row.hostname,
  redirectTo: row.redirectTo,
  status: row.sslStatus,
  verifiedAt: row.verifiedAt,
  createdAt: row.createdAt,
  records: recordsOf(row),
});

const loadProject = async (projectId: number, reqUser: IRequestUser) => {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { userId: true },
  });
  if (!project) throw notFound('Project not found');
  assertOwnership(reqUser, project.userId);
};

const loadDomain = async (id: number, reqUser: IRequestUser) => {
  const row = await prisma.domain.findUnique({ where: { id }, select: domainSelect });
  if (!row) throw notFound('Domain not found');
  assertOwnership(reqUser, row.project.userId);
  return row;
};

const assertEnvironment = async (environmentId: number, projectId: number) => {
  const env = await prisma.environment.findUnique({
    where: { id: environmentId },
    select: { projectId: true },
  });
  if (env?.projectId !== projectId) throw badRequest('The environment is not in this project');
};

const listDomains = async (projectId: number, reqUser: IRequestUser) => {
  await loadProject(projectId, reqUser);
  const rows = await prisma.domain.findMany({
    where: { projectId },
    orderBy: { id: 'asc' },
    select: domainSelect,
  });
  return rows.map(present);
};

const addDomain = async (
  projectId: number,
  reqUser: IRequestUser,
  input: { hostname: string; environmentId: number },
) => {
  await loadProject(projectId, reqUser);
  const hostname = normalizeHostname(input.hostname, config.APPS_DOMAIN);
  await assertEnvironment(input.environmentId, projectId);
  const taken = await prisma.domain.findUnique({ where: { hostname }, select: { id: true } });
  if (taken) throw conflict(`${hostname} is already added to a project`);

  try {
    const row = await prisma.domain.create({
      data: {
        projectId,
        environmentId: input.environmentId,
        hostname,
        verifyToken: randomBytes(24).toString('hex'),
        sslStatus: 'PENDING',
      },
      select: domainSelect,
    });
    return present(row);
  } catch (error) {
    // Two requests for one hostname at the same moment.
    if ((error as { code?: string }).code === 'P2002') {
      throw conflict(`${hostname} is already added to a project`);
    }
    throw error;
  }
};

/** Checks DNS now. Records that match move the domain from PENDING to VERIFIED. */
const verifyDomain = async (id: number, reqUser: IRequestUser, resolver?: Resolver) => {
  const row = await loadDomain(id, reqUser);
  const { verified, records } = await checkRecords(recordsOf(row), config.SERVER_IP, resolver);
  let current = row;
  if (verified && (row.sslStatus === 'PENDING' || row.sslStatus === 'FAILED')) {
    current = await prisma.domain.update({
      where: { id },
      data: { sslStatus: 'VERIFIED', verifiedAt: new Date() },
      select: domainSelect,
    });
  }
  return { ...present(current), verified, records };
};

const updateDomain = async (
  id: number,
  reqUser: IRequestUser,
  input: { environmentId?: number; redirectTo?: string | null },
) => {
  const row = await loadDomain(id, reqUser);
  const data: { environmentId?: number; redirectTo?: string | null } = {};

  if (input.environmentId !== undefined) {
    await assertEnvironment(input.environmentId, row.projectId);
    data.environmentId = input.environmentId;
  }
  if (input.redirectTo === null) data.redirectTo = null;
  else if (input.redirectTo !== undefined) {
    const target = normalizeHostname(input.redirectTo, config.APPS_DOMAIN);
    if (target === row.hostname) throw badRequest('A domain cannot redirect to itself');
    const other = await prisma.domain.findFirst({
      where: { hostname: target, projectId: row.projectId },
      select: { redirectTo: true },
    });
    if (!other) throw badRequest('Redirect to another domain of this project');
    if (other.redirectTo) throw badRequest(`${target} redirects itself; pick the final domain`);
    const pointedAt = await prisma.domain.count({ where: { redirectTo: row.hostname } });
    if (pointedAt > 0) throw badRequest('Other domains redirect here, so this one cannot redirect');
    data.redirectTo = target;
  }

  const updated = await prisma.domain.update({ where: { id }, data, select: domainSelect });
  return present(updated);
};

const deleteDomain = async (id: number, reqUser: IRequestUser) => {
  const row = await loadDomain(id, reqUser);
  await prisma.$transaction([
    prisma.domain.updateMany({
      where: { projectId: row.projectId, redirectTo: row.hostname },
      data: { redirectTo: null },
    }),
    prisma.domain.delete({ where: { id } }),
  ]);
};

/** For Caddy's on-demand TLS: may a certificate be issued for this hostname? */
const mayIssueCertificate = async (raw: string) => {
  const hostname = raw.trim().toLowerCase().replace(/\.$/, '');
  if (!hostname) return false;
  const row = await prisma.domain.findUnique({
    where: { hostname },
    select: { sslStatus: true, project: { select: { status: true } } },
  });
  return Boolean(
    row &&
    (row.sslStatus === 'VERIFIED' || row.sslStatus === 'ACTIVE') &&
    row.project.status === 'ACTIVE',
  );
};

export const DomainService = {
  listDomains,
  addDomain,
  verifyDomain,
  updateDomain,
  deleteDomain,
  mayIssueCertificate,
};
