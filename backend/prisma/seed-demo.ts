import { createHash, randomBytes } from 'node:crypto';
import { config } from '../src/core/config';
import { prisma } from '../src/core/db';
import { encryptSecret } from '../src/core/secrets';
import type { Prisma } from '../src/generated/prisma/client';
import type {
  AuditAction,
  CronRunStatus,
  DeploymentStatus,
  DeploymentStepName,
  DeploymentTrigger,
  IncidentEventType,
  IncidentSeverity,
  IncidentStatus,
  ReleaseStatus,
} from '../src/generated/prisma/enums';
import { computeAuditHash } from '../src/modules/audit/audit.hash';
import { siteHost, siteUrl } from '../src/core/site';

// Demo rows for every table, for local development only: `pnpm -C backend run db:seed:demo`.
// Not part of seed.ts, because the production `migrate` container runs that one.
// It only adds rows, all in one transaction, and does nothing when the demo data is already there.

type Tx = Prisma.TransactionClient;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const now = new Date();
const ago = (ms: number) => new Date(now.getTime() - ms);
const after = (date: Date, ms: number) => new Date(date.getTime() + ms);
const floorTo = (date: Date, ms: number) => new Date(Math.floor(date.getTime() / ms) * ms);

const fakeSha = (label: string) => createHash('sha1').update(label).digest('hex');
/** Between 0.8 and 1.2, and the same on every run. */
const wobble = (n: number) => 1 + 0.2 * Math.sin(n * 12.9898);

// ---------------------------------------------------------------- users

async function seedUsers(tx: Tx) {
  const planId = async (name: string) => (await tx.plan.findUniqueOrThrow({ where: { name } })).id;
  const free = await planId('Free');
  const pro = await planId('Pro');
  const enterprise = await planId('Enterprise');

  // Real Google ids are numbers, so nobody can log in as one of these users.
  const demoUser = (data: Prisma.UserUncheckedCreateInput & { googleId: string }) =>
    tx.user.upsert({ where: { googleId: data.googleId }, update: {}, create: data });

  const admin = await demoUser({
    googleId: 'demo-admin',
    name: 'Demo Admin',
    email: 'admin@demo.example.com',
    platformRole: 'SUPER_ADMIN',
    planId: enterprise,
    createdAt: ago(60 * DAY),
  });
  const subAdmin = await demoUser({
    googleId: 'demo-sub-admin',
    name: 'Demo Sub-admin',
    email: 'sub-admin@demo.example.com',
    platformRole: 'SUB_ADMIN',
    planId: pro,
    createdAt: ago(45 * DAY),
  });
  const member = await demoUser({
    googleId: 'demo-user',
    name: 'Demo User',
    email: 'user@demo.example.com',
    planId: pro,
    createdAt: ago(40 * DAY),
  });
  const suspended = await demoUser({
    googleId: 'demo-suspended',
    name: 'Demo Suspended',
    email: 'suspended@demo.example.com',
    planId: free,
    status: 'SUSPENDED',
    suspendedReason: 'Hosted a phishing page',
    createdAt: ago(20 * DAY),
  });

  // The first person who logged in here owns the demo projects, so they show up in their dashboard.
  const loggedIn = await tx.user.findFirst({
    where: { OR: [{ googleId: null }, { NOT: { googleId: { startsWith: 'demo-' } } }] },
    orderBy: { id: 'asc' },
  });
  return { admin, subAdmin, suspended, owner: loggedIn ?? member };
}

type Users = Awaited<ReturnType<typeof seedUsers>>;

async function seedAccountData(tx: Tx, { admin, owner }: Users) {
  // Hashes of random bytes nobody keeps, so these tokens cannot be used.
  const tokenHash = () => createHash('sha256').update(randomBytes(32)).digest('hex');
  await tx.apiToken.createMany({
    data: [
      {
        userId: owner.id,
        name: 'Demo CI token',
        tokenHash: tokenHash(),
        lastUsedAt: ago(3 * HOUR),
      },
      { userId: owner.id, name: 'Demo laptop token', tokenHash: tokenHash() },
    ],
  });

  await tx.notificationChannel.createMany({
    data: [
      {
        userId: owner.id,
        channel: 'EMAIL',
        target: 'alerts@example.com',
        events: ['DEPLOY_FAILED', 'INCIDENT', 'CRON_FAILED'],
      },
      {
        userId: owner.id,
        channel: 'SLACK',
        target: 'https://example.com/hooks/slack',
        events: ['DEPLOY_FAILED', 'INCIDENT'],
      },
      {
        userId: owner.id,
        channel: 'DISCORD',
        target: 'https://example.com/hooks/discord',
        events: ['INCIDENT'],
      },
      {
        userId: owner.id,
        channel: 'WEBHOOK',
        target: 'https://example.com/hooks/deploycraft',
        events: ['CRON_FAILED'],
      },
    ],
  });

  await tx.announcement.createMany({
    data: [
      {
        message: 'Release checklists are now available on every release page.',
        type: 'INFO',
        startsAt: ago(DAY),
        endsAt: after(now, 6 * DAY),
        createdBy: admin.id,
      },
      {
        message: 'Planned database maintenance: deployments pause for about 15 minutes.',
        type: 'MAINTENANCE',
        startsAt: after(now, 3 * DAY),
        endsAt: after(now, 3 * DAY + HOUR),
        createdBy: admin.id,
      },
      {
        message: 'Builds were slower than usual. This is fixed.',
        type: 'WARNING',
        startsAt: ago(10 * DAY),
        endsAt: ago(9 * DAY),
        createdBy: admin.id,
      },
    ],
  });
}

// ---------------------------------------------------------------- projects

async function seedProjects(tx: Tx, { owner, suspended }: Users) {
  const envVar = (key: string, value: string, isSecret = false) => ({
    key,
    valueEncrypted: encryptSecret(value),
    isSecret,
  });

  const shop = await tx.project.create({
    data: {
      userId: owner.id,
      name: 'Demo Storefront',
      slug: SHOP_SLUG,
      repoId: 900000001n,
      repoFullName: 'deploycraft-demo/storefront',
      repoPrivate: true,
      framework: 'vite',
      installCommand: 'npm ci',
      buildCommand: 'npm run build',
      outputDirectory: 'dist',
      nodeVersion: '24',
      statusPageEnabled: true,
      createdAt: ago(30 * DAY),
    },
  });
  const docs = await tx.project.create({
    data: {
      userId: owner.id,
      name: 'Demo Docs',
      slug: 'demo-docs',
      repoId: 900000002n,
      repoFullName: 'deploycraft-demo/docs',
      framework: 'astro',
      installCommand: 'npm ci',
      buildCommand: 'npm run build',
      outputDirectory: 'dist',
      rootDirectory: 'website',
      nodeVersion: '24',
      createdAt: ago(22 * DAY),
    },
  });
  const landing = await tx.project.create({
    data: {
      userId: suspended.id,
      name: 'Demo Landing',
      slug: 'demo-landing',
      repoId: 900000003n,
      repoFullName: 'deploycraft-demo/landing',
      status: 'SUSPENDED',
      createdAt: ago(16 * DAY),
    },
  });

  const environment = (
    data: Omit<Prisma.EnvironmentUncheckedCreateInput, 'envVars'>,
    envVars: ReturnType<typeof envVar>[] = [],
  ) => tx.environment.create({ data: { ...data, envVars: { create: envVars } } });

  // Production and staging share some keys and not others, so comparing them shows every case.
  const shopProduction = await environment(
    { projectId: shop.id, name: 'production', branch: 'main', status: 'HEALTHY' },
    [
      envVar('VITE_API_URL', 'https://api.shop.example.com'),
      envVar('VITE_CURRENCY', 'BDT'),
      envVar('VITE_ANALYTICS_ID', 'demo-analytics'),
      envVar('PAYMENT_SECRET_KEY', 'demo-value-not-a-real-key', true),
    ],
  );
  const shopStaging = await environment(
    { projectId: shop.id, name: 'staging', branch: 'develop', status: 'DEGRADED' },
    [
      envVar('VITE_API_URL', 'https://api.staging.shop.example.com'),
      envVar('VITE_CURRENCY', 'BDT'),
      envVar('VITE_DEBUG', 'true'),
      envVar('PAYMENT_SECRET_KEY', 'demo-staging-value-not-a-real-key', true),
    ],
  );
  const shopPreview = await environment({
    projectId: shop.id,
    name: 'pr-12',
    branch: 'feature/wishlist',
    status: 'HEALTHY',
  });
  const docsProduction = await environment(
    { projectId: docs.id, name: 'production', branch: 'main', status: 'HEALTHY' },
    [envVar('SITE_URL', 'https://docs.example.org')],
  );
  // Never deployed.
  await environment({ projectId: docs.id, name: 'staging', branch: 'next', status: 'IDLE' });
  const landingProduction = await environment({
    projectId: landing.id,
    name: 'production',
    branch: 'main',
    status: 'DOWN',
  });

  const verifyToken = () => randomBytes(24).toString('hex');
  await tx.domain.createMany({
    data: [
      {
        projectId: shop.id,
        environmentId: shopProduction.id,
        hostname: 'shop.example.com',
        verifyToken: verifyToken(),
        verifiedAt: ago(24 * DAY),
        sslStatus: 'ACTIVE',
      },
      {
        projectId: shop.id,
        environmentId: shopProduction.id,
        hostname: 'www.shop.example.com',
        redirectTo: 'shop.example.com',
        verifyToken: verifyToken(),
        verifiedAt: ago(24 * DAY),
        sslStatus: 'ACTIVE',
      },
      {
        projectId: shop.id,
        environmentId: shopStaging.id,
        hostname: 'staging.shop.example.com',
        verifyToken: verifyToken(),
        verifiedAt: ago(2 * HOUR),
        sslStatus: 'VERIFIED',
      },
      {
        projectId: docs.id,
        environmentId: docsProduction.id,
        hostname: 'docs.example.org',
        verifyToken: verifyToken(),
        sslStatus: 'PENDING',
      },
      {
        projectId: landing.id,
        environmentId: landingProduction.id,
        hostname: 'landing.example.net',
        verifyToken: verifyToken(),
        verifiedAt: ago(14 * DAY),
        sslStatus: 'FAILED',
      },
    ],
  });

  return {
    shop,
    docs,
    landing,
    shopProduction,
    shopStaging,
    shopPreview,
    docsProduction,
    landingProduction,
  };
}

type Projects = Awaited<ReturnType<typeof seedProjects>>;

// ---------------------------------------------------------------- releases

async function seedReleases(tx: Tx, { owner }: Users, { shop, docs }: Projects) {
  const release = async (
    projectId: number,
    version: string,
    title: string,
    status: ReleaseStatus,
    createdDaysAgo: number,
    publishedAt: Date | null,
    /** Checklist: title and whether it is done. */
    checklist: [string, boolean][],
  ) => {
    const { id } = await tx.release.create({
      data: {
        projectId,
        createdById: owner.id,
        version,
        title,
        tag: `v${version}`,
        notes: `${title}. Demo release notes.`,
        changelog: publishedAt ? `## ${version}\n\n- ${title}\n- Small fixes` : null,
        status,
        publishedAt,
        createdAt: ago(createdDaysAgo * DAY),
        checklistItems: {
          create: checklist.map(([item, checked], position) => ({
            title: item,
            checked,
            position,
          })),
        },
      },
    });
    return id;
  };

  return {
    shop100: await release(
      shop.id,
      '1.0.0',
      'First public version',
      'RELEASED',
      27,
      ago(25 * DAY),
      [
        ['Test the order form', true],
        ['Point the domain to production', true],
      ],
    ),
    shop110: await release(shop.id, '1.1.0', 'New checkout', 'ROLLED_BACK', 14, ago(12 * DAY), [
      ['Test payments on staging', true],
      ['Check totals with a discount', false],
    ]),
    shop111: await release(shop.id, '1.1.1', 'Checkout totals fix', 'RELEASED', 10, ago(9 * DAY), [
      ['Check totals with a discount', true],
      ['Review by a second developer', true],
      ['Watch errors for one hour', true],
    ]),
    shop120: await release(shop.id, '1.2.0', 'Faster product pages', 'RELEASED', 4, ago(2 * DAY), [
      ['Compare page speed before and after', true],
      ['Check images on mobile', true],
    ]),
    shop130: await release(shop.id, '1.3.0', 'Wishlist', 'IN_PROGRESS', 2, null, [
      ['Design approved', true],
      ['Wishlist page', true],
      ['Save the wishlist after login', false],
      ['Test on staging', false],
      ['Write the changelog', false],
    ]),
    shop200: await release(shop.id, '2.0.0', 'Multi-language shop', 'PLANNED', 1, null, [
      ['Choose the first two languages', false],
      ['Translate the product pages', false],
    ]),
    docs100: await release(docs.id, '1.0.0', 'Docs go live', 'RELEASED', 21, ago(20 * DAY), [
      ['Check every link', true],
    ]),
  };
}

type Releases = Awaited<ReturnType<typeof seedReleases>>;

// ---------------------------------------------------------------- deployments

const STEPS: { name: DeploymentStepName; share: number; lines: string[] }[] = [
  { name: 'CLONE', share: 0.05, lines: ['Cloning the repository', 'Checked out the commit'] },
  { name: 'INSTALL', share: 0.3, lines: ['npm ci', 'added 312 packages in 21s'] },
  {
    name: 'BUILD',
    share: 0.35,
    lines: ['npm run build', '184 modules transformed', 'dist/index.html 0.62 kB', 'built in 6.4s'],
  },
  { name: 'PUSH', share: 0.1, lines: ['Pushing the image', 'Image pushed'] },
  { name: 'START', share: 0.05, lines: ['Container started'] },
  { name: 'HEALTH_CHECK', share: 0.1, lines: ['Health check passed'] },
  { name: 'TRAFFIC_SWITCH', share: 0.03, lines: ['Traffic moved to the new version'] },
  { name: 'CLEANUP', share: 0.02, lines: ['Old containers removed'] },
];

interface DemoDeployment {
  key: string;
  environment: { id: number; projectId: number; name: string; branch: string };
  slug: string;
  commit: string;
  startedAgo: number;
  minutes?: number;
  status?: DeploymentStatus;
  trigger?: DeploymentTrigger;
  /** The step a failed, cancelled or running deployment got to. */
  stoppedAt?: DeploymentStepName;
  errorMessage?: string;
  releaseId?: number;
  prNumber?: number;
  /** Key of the deployment this one rolled back. */
  rollbackOf?: string;
  rollbackReason?: string;
  /** It serves the environment's traffic now. */
  current?: boolean;
}

function demoDeployments(projects: Projects, releases: Releases): DemoDeployment[] {
  const production = { environment: projects.shopProduction, slug: projects.shop.slug };
  const staging = { environment: projects.shopStaging, slug: projects.shop.slug };
  const docs = { environment: projects.docsProduction, slug: projects.docs.slug };

  return [
    {
      ...production,
      key: 'shop-first',
      commit: 'Set up the storefront',
      startedAgo: 28 * DAY,
      trigger: 'MANUAL',
    },
    {
      ...production,
      key: 'shop-1.0.0',
      commit: 'Add the order form',
      startedAgo: 25 * DAY,
      releaseId: releases.shop100,
    },
    {
      ...production,
      key: 'shop-type-error',
      commit: 'Add product filters',
      startedAgo: 21 * DAY,
      minutes: 2,
      status: 'FAILED',
      stoppedAt: 'BUILD',
      errorMessage:
        "src/filters.ts(14,7): error TS2322: Type 'string' is not assignable to 'number'",
    },
    {
      ...production,
      key: 'shop-filters',
      commit: 'Fix the filter type',
      startedAgo: 21 * DAY - HOUR,
    },
    {
      ...production,
      key: 'shop-env-change',
      commit: 'Fix the filter type',
      startedAgo: 16 * DAY,
      trigger: 'ENV_CHANGE',
    },
    {
      ...production,
      key: 'shop-1.1.0',
      commit: 'Rework the checkout',
      startedAgo: 12 * DAY,
      status: 'ROLLED_BACK',
      releaseId: releases.shop110,
    },
    {
      ...production,
      key: 'shop-rollback',
      commit: 'Fix the filter type',
      startedAgo: 12 * DAY - 80 * MINUTE,
      minutes: 1,
      trigger: 'ROLLBACK',
      rollbackOf: 'shop-1.1.0',
      rollbackReason: 'Checkout shows a wrong total when a discount is used',
    },
    {
      ...production,
      key: 'shop-1.1.1',
      commit: 'Count the discount once',
      startedAgo: 9 * DAY,
      releaseId: releases.shop111,
    },
    {
      ...production,
      key: 'shop-cancelled',
      commit: 'Try a new header',
      startedAgo: 5 * DAY,
      minutes: 1,
      status: 'CANCELLED',
      stoppedAt: 'INSTALL',
    },
    {
      ...production,
      key: 'shop-redeploy',
      commit: 'Count the discount once',
      startedAgo: 4 * DAY,
      trigger: 'REDEPLOY',
    },
    {
      ...production,
      key: 'shop-1.2.0',
      commit: 'Load product images lazily',
      startedAgo: 2 * DAY,
      releaseId: releases.shop120,
      current: true,
    },
    { ...staging, key: 'staging-first', commit: 'Start the wishlist page', startedAgo: 6 * DAY },
    {
      ...staging,
      key: 'staging-unhealthy',
      commit: 'Change the start page',
      startedAgo: 3 * DAY,
      status: 'FAILED',
      stoppedAt: 'HEALTH_CHECK',
      errorMessage: 'The app did not pass its health check after 15 tries',
    },
    {
      ...staging,
      key: 'staging-live',
      commit: 'Show the wishlist button',
      startedAgo: DAY,
      releaseId: releases.shop130,
      current: true,
    },
    {
      ...staging,
      key: 'staging-building',
      commit: 'Save the wishlist after login',
      startedAgo: 2 * MINUTE,
      status: 'BUILDING',
      stoppedAt: 'BUILD',
    },
    {
      ...staging,
      key: 'staging-pending',
      commit: 'Rename the wishlist menu item',
      startedAgo: MINUTE,
      status: 'PENDING',
    },
    {
      environment: projects.shopPreview,
      slug: projects.shop.slug,
      key: 'preview',
      commit: 'Wishlist: first version',
      startedAgo: 7 * HOUR,
      trigger: 'PR',
      prNumber: 12,
      current: true,
    },
    {
      ...docs,
      key: 'docs-1.0.0',
      commit: 'Write the first pages',
      startedAgo: 20 * DAY,
      releaseId: releases.docs100,
    },
    {
      ...docs,
      key: 'docs-nightly',
      commit: 'Write the first pages',
      startedAgo: 10 * DAY,
      trigger: 'CRON',
    },
    {
      ...docs,
      key: 'docs-live',
      commit: 'Add a search box',
      startedAgo: DAY + 2 * HOUR,
      current: true,
    },
    {
      environment: projects.landingProduction,
      slug: projects.landing.slug,
      key: 'landing',
      commit: 'Landing page',
      startedAgo: 15 * DAY,
      current: true,
    },
  ];
}

/** Steps and log lines up to where the deployment got, with times that add up. */
function stepsAndLogs(deployment: DemoDeployment, startedAt: Date, duration: number) {
  const { status = 'SUCCESS', stoppedAt, errorMessage } = deployment;
  const steps: Prisma.DeploymentStepCreateManyDeploymentInput[] = [];
  const logs: Prisma.BuildLogCreateManyDeploymentInput[] = [];
  if (status === 'PENDING') return { steps, logs };

  let at = startedAt;
  const log = (line: string) => logs.push({ seq: logs.length + 1, line, ts: at });
  for (const { name, share, lines } of STEPS) {
    const stepStart = at;
    if (name === stoppedAt) {
      log(lines[0]!);
      const running = status === 'BUILDING';
      at = running ? now : after(startedAt, duration);
      if (errorMessage) log(errorMessage);
      steps.push({
        name,
        status: running ? 'RUNNING' : 'FAILED',
        startedAt: stepStart,
        finishedAt: running ? null : at,
      });
      break;
    }
    at = after(stepStart, Math.round(duration * share));
    for (const line of lines) log(line);
    steps.push({ name, status: 'SUCCESS', startedAt: stepStart, finishedAt: at });
  }
  return { steps, logs };
}

async function seedDeployments(tx: Tx, users: Users, projects: Projects, releases: Releases) {
  const created = new Map<string, { id: number; startedAt: Date; finishedAt: Date | null }>();
  // Oldest first: the worker treats a higher id as the newer deployment.
  const list = demoDeployments(projects, releases).toSorted((a, b) => b.startedAgo - a.startedAgo);

  for (const deployment of list) {
    const { environment, status = 'SUCCESS', trigger = 'PUSH', minutes = 3 } = deployment;
    const startedAt = ago(deployment.startedAgo);
    const waiting = status === 'PENDING';
    const finishedAt = waiting || status === 'BUILDING' ? null : after(startedAt, minutes * MINUTE);
    const wentLive = status === 'SUCCESS' || status === 'ROLLED_BACK';
    const { steps, logs } = stepsAndLogs(deployment, startedAt, minutes * MINUTE);
    const byHand = trigger === 'MANUAL' || trigger === 'REDEPLOY' || trigger === 'ROLLBACK';

    const { id } = await tx.deployment.create({
      data: {
        projectId: environment.projectId,
        environmentId: environment.id,
        triggeredById: byHand ? users.owner.id : null,
        releaseId: deployment.releaseId ?? null,
        commitSha: fakeSha(deployment.commit),
        commitMessage: deployment.commit,
        commitAuthor: 'Demo Developer',
        commitAt: after(startedAt, -45 * MINUTE),
        branch: environment.branch,
        prNumber: deployment.prNumber ?? null,
        trigger,
        status,
        url: wentLive ? siteUrl(siteHost(deployment.slug, environment.name)) : null,
        errorMessage: deployment.errorMessage ?? null,
        startedAt: waiting ? null : startedAt,
        finishedAt,
        rollbackOfId: deployment.rollbackOf ? created.get(deployment.rollbackOf)!.id : null,
        rollbackReason: deployment.rollbackReason ?? null,
        createdAt: after(startedAt, -5_000),
        steps: { createMany: { data: steps } },
        buildLogs: { createMany: { data: logs } },
      },
    });
    if (wentLive) {
      await tx.deployment.update({
        where: { id },
        data: { imageRef: `${config.REGISTRY_URL}/project-${environment.projectId}:${id}` },
      });
    }
    if (deployment.current) {
      await tx.environment.update({
        where: { id: environment.id },
        data: { currentDeploymentId: id },
      });
    }
    created.set(deployment.key, { id, startedAt, finishedAt });
  }
  return created;
}

type Deployments = Awaited<ReturnType<typeof seedDeployments>>;

// ---------------------------------------------------------------- incidents

interface DemoIncident {
  deployment: string;
  environment: { id: number; projectId: number };
  releaseId?: number;
  title: string;
  description: string;
  severity: IncidentSeverity;
  startedAt: Date;
  /** Every status after OPEN, with the minutes since the start. */
  statuses?: [IncidentStatus, number][];
  /** Other events, with the minutes since the start. */
  events?: [IncidentEventType, string, number][];
  postmortem?: { rootCause: string; resolution: string; lessons: string; actionItems: string };
}

async function seedIncidents(
  tx: Tx,
  { owner }: Users,
  { shopProduction, shopStaging, docsProduction }: Projects,
  releases: Releases,
  deployments: Deployments,
) {
  const incidents: DemoIncident[] = [
    {
      deployment: 'shop-1.1.0',
      environment: shopProduction,
      releaseId: releases.shop110,
      title: 'Checkout shows a wrong total',
      description: 'The discount is taken off twice, so customers pay too little.',
      severity: 'SEV1',
      startedAt: ago(12 * DAY - 20 * MINUTE),
      statuses: [
        ['INVESTIGATING', 5],
        ['MITIGATED', 62],
        ['RESOLVED', 75],
        ['CLOSED', 24 * 60],
      ],
      events: [
        ['DEPLOYMENT_LINKED', 'Linked to the deployment of 1.1.0', 8],
        ['COMMENT', 'It only happens when a discount code is used.', 20],
        ['UPDATE', 'Rolling back to the version before 1.1.0', 58],
        ['RESOLVED', 'Totals are correct again', 75],
      ],
      postmortem: {
        rootCause: 'The new checkout applied the discount in the cart and again in the total.',
        resolution: 'Rolled back to the previous version, then shipped the fix in 1.1.1.',
        lessons:
          'The checklist item for discounts was not ticked, but the release went out anyway.',
        actionItems: '- Add a test for discounts\n- Do not publish with open checklist items',
      },
    },
    {
      deployment: 'shop-redeploy',
      environment: shopProduction,
      title: 'Product pages answer slowly',
      description: 'Pages take more than four seconds to load.',
      severity: 'SEV2',
      startedAt: ago(4 * DAY - 2 * HOUR),
      statuses: [
        ['INVESTIGATING', 10],
        ['RESOLVED', 35],
      ],
      events: [['COMMENT', 'The product images are far too large.', 18]],
      postmortem: {
        rootCause: 'Full-size images were loaded for every product in the list.',
        resolution: 'Replaced the largest images by hand.',
        lessons: 'Page speed is not checked before a release.',
        actionItems: '- Load images lazily (1.2.0)',
      },
    },
    {
      deployment: 'shop-1.2.0',
      environment: shopProduction,
      releaseId: releases.shop120,
      title: 'Some product images stay empty',
      description: 'Reported on older phones after 1.2.0.',
      severity: 'SEV3',
      startedAt: ago(DAY),
      statuses: [['INVESTIGATING', 30]],
      events: [['COMMENT', 'Seen on two older phones so far.', 45]],
    },
    {
      deployment: 'staging-live',
      environment: shopStaging,
      title: 'Wishlist button overlaps the price',
      description: 'Only on small screens.',
      severity: 'SEV4',
      startedAt: ago(5 * HOUR),
    },
    {
      deployment: 'docs-live',
      environment: docsProduction,
      title: 'Search returns no results',
      description: 'The search index was not built.',
      severity: 'SEV2',
      startedAt: ago(20 * HOUR),
      statuses: [
        ['INVESTIGATING', 15],
        ['MITIGATED', 50],
      ],
    },
  ];

  const ids: number[] = [];
  for (const incident of incidents) {
    const { environment, startedAt, statuses = [], events = [] } = incident;
    const at = (minutes: number) => after(startedAt, minutes * MINUTE);
    const resolved = statuses.find(([status]) => status === 'RESOLVED');

    // The same messages the incidents service writes.
    const timeline: [IncidentEventType, string, number][] = [
      ['CREATED', 'Incident created', 0],
      ...statuses.map(([status, minutes], index): [IncidentEventType, string, number] => [
        'STATUS_CHANGE',
        `Status changed from ${statuses[index - 1]?.[0] ?? 'OPEN'} to ${status}`,
        minutes,
      ]),
      ...events,
    ];

    const { id } = await tx.incident.create({
      data: {
        projectId: environment.projectId,
        environmentId: environment.id,
        createdById: owner.id,
        deploymentId: deployments.get(incident.deployment)!.id,
        releaseId: incident.releaseId ?? null,
        title: incident.title,
        description: incident.description,
        severity: incident.severity,
        status: statuses.at(-1)?.[0] ?? 'OPEN',
        startedAt,
        resolvedAt: resolved ? at(resolved[1]) : null,
        createdAt: startedAt,
        events: {
          create: timeline
            .toSorted((a, b) => a[2] - b[2])
            .map(([type, message, minutes]) => ({
              type,
              message,
              createdById: owner.id,
              createdAt: at(minutes),
            })),
        },
        ...(incident.postmortem
          ? { postmortem: { create: { ...incident.postmortem, createdById: owner.id } } }
          : {}),
      },
    });
    ids.push(id);
  }
  return ids;
}

// ---------------------------------------------------------------- cron jobs

async function seedCronJobs(tx: Tx, { shopProduction, shopStaging, docsProduction }: Projects) {
  const job = async (
    environmentId: number,
    schedule: string,
    target: string,
    /** Newest first. */
    runs: { startedAt: Date; status: CronRunStatus; output: string | null }[],
    enabled = true,
  ) => {
    await tx.cronJob.create({
      data: {
        environmentId,
        schedule,
        target,
        enabled,
        lastRunAt: runs[0]?.startedAt ?? null,
        lastStatus: runs[0]?.status ?? null,
        runs: {
          create: runs.toReversed().map((run) => ({
            ...run,
            finishedAt: run.status === 'RUNNING' ? null : after(run.startedAt, 4_000),
          })),
        },
      },
    });
  };

  const today3am = after(floorTo(now, DAY), 3 * HOUR);
  const last3am = today3am > now ? after(today3am, -DAY) : today3am;
  await job(
    shopProduction.id,
    '0 3 * * *',
    'https://shop.example.com/api/cron/clean-carts',
    Array.from({ length: 7 }, (_, day) => ({
      startedAt: after(last3am, -day * DAY),
      status: 'SUCCESS' as const,
      output: `Removed ${12 + day * 3} old carts`,
    })),
  );
  await job(
    shopProduction.id,
    '*/30 * * * *',
    'https://shop.example.com/api/cron/sync-stock',
    Array.from({ length: 10 }, (_, index) => {
      const failed = index === 0 || index === 6;
      return {
        startedAt: after(floorTo(now, 30 * MINUTE), -index * 30 * MINUTE),
        status: failed ? ('FAILED' as const) : ('SUCCESS' as const),
        output: failed ? 'HTTP 504: the stock service did not answer' : 'Stock updated',
      };
    }),
  );
  await job(docsProduction.id, '0 * * * *', 'https://docs.example.org/api/cron/index', [
    { startedAt: floorTo(now, HOUR), status: 'RUNNING', output: null },
    { startedAt: after(floorTo(now, HOUR), -HOUR), status: 'SUCCESS', output: 'Indexed 48 pages' },
  ]);
  await job(
    shopStaging.id,
    '0 6 * * 1',
    'https://staging.shop.example.com/api/cron/report',
    [],
    false,
  );
}

// ---------------------------------------------------------------- analytics

async function seedAnalytics(tx: Tx, { shop, docs, landing }: Projects) {
  const deployments = await tx.deployment.findMany({
    where: { projectId: { in: [shop.id, docs.id, landing.id] }, finishedAt: { not: null } },
    select: { projectId: true, startedAt: true, finishedAt: true },
  });

  const traffic = [
    { project: shop, perHour: 900, stoppedAt: now },
    { project: docs, perHour: 160, stoppedAt: now },
    // No requests since it was suspended.
    { project: landing, perHour: 60, stoppedAt: ago(3 * DAY) },
  ];
  for (const { project, perHour, stoppedAt } of traffic) {
    const hourly: Prisma.RequestStatsHourlyCreateManyInput[] = [];
    const daily = new Map<number, { requests: number; bytes: number }>();

    const firstHour = floorTo(project.createdAt, HOUR).getTime();
    for (let hour = firstHour; hour <= stoppedAt.getTime(); hour += HOUR) {
      const n = hour / HOUR;
      // Busiest around 15:00 UTC, quiet at night.
      const timeOfDay = 1 + 0.6 * Math.sin(((new Date(hour).getUTCHours() - 9) / 24) * 2 * Math.PI);
      const requests = Math.round(perHour * timeOfDay * wobble(n));
      const s5xx = Math.round(requests * 0.004 * wobble(n + 1));
      const s4xx = Math.round(requests * 0.03 * wobble(n + 2));
      const bytes = requests * 42_000;
      hourly.push({
        projectId: project.id,
        hour: new Date(hour),
        requests,
        s2xx: requests - s4xx - s5xx,
        s4xx,
        s5xx,
        bytes: BigInt(bytes),
        p95Ms: Math.round(180 * wobble(n + 3)),
      });
      const day = Math.floor(hour / DAY) * DAY;
      const total = daily.get(day) ?? { requests: 0, bytes: 0 };
      daily.set(day, { requests: total.requests + requests, bytes: total.bytes + bytes });
    }
    await tx.requestStatsHourly.createMany({ data: hourly });

    // Daily rows add up the hourly ones and the real length of the deployments.
    await tx.usageDaily.createMany({
      data: [...daily].map(([day, total], index) => ({
        userId: project.userId,
        projectId: project.id,
        date: new Date(day),
        buildMinutes: deployments
          .filter((d) => d.projectId === project.id)
          .filter((d) => floorTo(d.startedAt!, DAY).getTime() === day)
          .reduce(
            (sum, d) =>
              sum + Math.ceil((d.finishedAt!.getTime() - d.startedAt!.getTime()) / MINUTE),
            0,
          ),
        bandwidth: BigInt(total.bytes),
        cpuSeconds: total.requests * 0.02,
        memoryMbAvg: 64 * wobble(day / DAY),
        memorySamples: 1,
        storage: BigInt(48_000_000 + index * 1_500_000),
      })),
    });
  }
}

// ---------------------------------------------------------------- moderation and audit

async function seedAbuseReports(
  tx: Tx,
  { admin, subAdmin, owner }: Users,
  { shop, landing }: Projects,
) {
  await tx.abuseReport.createMany({
    data: [
      {
        projectId: landing.id,
        reporterEmail: 'reporter@example.com',
        reason: 'Phishing',
        details: 'The page copies the login form of a bank.',
        status: 'RESOLVED',
        resolvedById: admin.id,
        resolvedAt: ago(3 * DAY),
        note: 'Confirmed. The project and its owner are suspended.',
        createdAt: ago(4 * DAY),
      },
      {
        projectId: shop.id,
        reporterEmail: 'visitor@example.com',
        reason: 'Spam',
        details: 'I do not like the newsletter pop-up.',
        status: 'DISMISSED',
        resolvedById: subAdmin.id,
        resolvedAt: ago(7 * DAY),
        note: 'Not abuse.',
        createdAt: ago(8 * DAY),
      },
      {
        projectId: landing.id,
        reporterEmail: owner.email ?? 'user@demo.example.com',
        userId: owner.id,
        reason: 'Copyright',
        details: 'The page uses our product photos.',
        createdAt: ago(6 * HOUR),
      },
    ],
  });
}

async function seedAuditLogs(
  tx: Tx,
  { admin, suspended, owner }: Users,
  { shop, landing, shopProduction }: Projects,
  releases: Releases,
  deployments: Deployments,
  incidentIds: number[],
) {
  const own = { actorId: owner.id, ownerId: owner.id, projectId: shop.id, isAdmin: false };
  const byAdmin = {
    actorId: admin.id,
    ownerId: suspended.id,
    projectId: landing.id,
    isAdmin: true,
  };
  // Oldest first. `after` looks like what the audit middleware stores.
  const entries: (typeof own & {
    action: AuditAction;
    resourceType: string;
    resourceId: number;
    before?: Prisma.InputJsonObject;
    after: Prisma.InputJsonObject;
    ts: Date;
  })[] = [
    {
      ...own,
      action: 'CREATE',
      resourceType: 'projects',
      resourceId: shop.id,
      after: { statusCode: 201, request: { name: shop.name, repoFullName: shop.repoFullName } },
      ts: ago(30 * DAY),
    },
    {
      ...own,
      action: 'CREATE',
      resourceType: 'deployments',
      resourceId: deployments.get('shop-first')!.id,
      after: { statusCode: 201, request: { environmentId: shopProduction.id } },
      ts: ago(28 * DAY),
    },
    {
      ...own,
      action: 'UPDATE',
      resourceType: 'environment_variable',
      resourceId: shopProduction.id,
      after: {
        statusCode: 200,
        request: { envVars: [{ key: 'VITE_CURRENCY', value: '[REDACTED]', isSecret: false }] },
      },
      ts: ago(16 * DAY),
    },
    {
      ...own,
      action: 'PUBLISH',
      resourceType: 'releases',
      resourceId: releases.shop110,
      before: { status: 'IN_PROGRESS' },
      after: { status: 'RELEASED' },
      ts: ago(12 * DAY),
    },
    {
      ...own,
      action: 'CREATE',
      resourceType: 'incidents',
      resourceId: incidentIds[0]!,
      after: { statusCode: 201, request: { severity: 'SEV1' } },
      ts: ago(12 * DAY - 20 * MINUTE),
    },
    {
      ...own,
      action: 'ROLLBACK',
      resourceType: 'deployments',
      resourceId: deployments.get('shop-1.1.0')!.id,
      before: { status: 'SUCCESS' },
      after: { status: 'ROLLED_BACK' },
      ts: ago(12 * DAY - 80 * MINUTE),
    },
    {
      ...own,
      action: 'UPDATE',
      resourceType: 'projects',
      resourceId: shop.id,
      before: { statusPageEnabled: false },
      after: { statusPageEnabled: true },
      ts: ago(6 * DAY),
    },
    {
      ...byAdmin,
      action: 'SUSPEND',
      resourceType: 'users',
      resourceId: suspended.id,
      before: { status: 'ACTIVE' },
      after: { status: 'SUSPENDED', reason: suspended.suspendedReason },
      ts: ago(3 * DAY),
    },
    {
      ...byAdmin,
      action: 'SUSPEND',
      resourceType: 'projects',
      resourceId: landing.id,
      before: { status: 'ACTIVE' },
      after: { status: 'SUSPENDED' },
      ts: ago(3 * DAY - MINUTE),
    },
  ];

  // The lock of audit.service.ts: a running API must not add an entry in between.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(7001201)`;
  const last = await tx.auditLog.findFirst({
    orderBy: { id: 'desc' },
    select: { currentHash: true },
  });
  let prevHash = last?.currentHash ?? null;
  for (const { projectId, ...entry } of entries) {
    const ip = entry.isAdmin ? '203.0.113.7' : '203.0.113.24';
    const currentHash = computeAuditHash({
      ...entry,
      prevHash,
      before: entry.before,
      resourceId: String(entry.resourceId),
      ip,
      ts: entry.ts.toISOString(),
    });
    await tx.auditLog.create({ data: { ...entry, projectId, ip, prevHash, currentHash } });
    prevHash = currentHash;
  }
}

// ----------------------------------------------------------------

const SHOP_SLUG = 'demo-storefront';

async function main() {
  if (config.NODE_ENV === 'production') throw new Error('Demo data is not for production');
  if (await prisma.project.findUnique({ where: { slug: SHOP_SLUG }, select: { id: true } })) {
    console.log(`Demo data is already there (project "${SHOP_SLUG}"). Nothing changed.`);
    return;
  }

  const owner = await prisma.$transaction(
    async (tx) => {
      const users = await seedUsers(tx);
      await seedAccountData(tx, users);
      const projects = await seedProjects(tx, users);
      const releases = await seedReleases(tx, users, projects);
      const deployments = await seedDeployments(tx, users, projects, releases);
      const incidentIds = await seedIncidents(tx, users, projects, releases, deployments);
      await seedCronJobs(tx, projects);
      await seedAnalytics(tx, projects);
      await seedAbuseReports(tx, users, projects);
      await seedAuditLogs(tx, users, projects, releases, deployments, incidentIds);
      return users.owner;
    },
    // A few hundred queries: slow when the database is far away.
    { maxWait: 30_000, timeout: 5 * MINUTE },
  );
  console.log(`Seeded demo data. The demo projects belong to user ${owner.id}.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
