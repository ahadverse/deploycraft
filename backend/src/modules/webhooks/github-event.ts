import { githubEventJobSchema, type GithubEventJob } from '@deploycraft/shared';
import { z } from 'zod';
import { badRequest } from '@/core/errors/app-error';

// Only the fields we read from GitHub's payloads.
const base = {
  installation: z.object({ id: z.number() }),
  repository: z.object({ id: z.number(), full_name: z.string() }),
};

const pushPayload = z.object({
  ...base,
  ref: z.string(),
  after: z.string(),
  deleted: z.boolean(),
  head_commit: z
    .object({ message: z.string(), timestamp: z.string(), author: z.object({ name: z.string() }) })
    .nullable(),
});

const pullRequestPayload = z.object({
  ...base,
  action: z.string(),
  number: z.number(),
  pull_request: z.object({
    title: z.string(),
    merged: z.boolean().nullable().optional(),
    head: z.object({
      ref: z.string(),
      sha: z.string(),
      // null when the fork has been deleted.
      repo: z.object({ id: z.number() }).nullable(),
    }),
    base: z.object({ ref: z.string() }),
  }),
});

const PR_ACTIONS = ['opened', 'synchronize', 'reopened', 'closed'];

function parse<T>(schema: z.ZodType<T>, payload: unknown): T {
  const result = schema.safeParse(payload);
  if (!result.success) throw badRequest('Unexpected webhook payload', result.error.issues);
  return result.data;
}

/** The job for a delivery, or null when there is nothing to do (ping, tag push, label, ...). */
export function toGithubEventJob(
  event: string,
  deliveryId: string,
  payload: unknown,
): GithubEventJob | null {
  if (event === 'push') {
    const push = parse(pushPayload, payload);
    if (push.deleted || !push.ref.startsWith('refs/heads/')) return null;
    const commit = push.head_commit;
    return parse(githubEventJobSchema, {
      type: 'push',
      deliveryId,
      installationId: push.installation.id,
      repoId: push.repository.id,
      repoFullName: push.repository.full_name,
      branch: push.ref.slice('refs/heads/'.length),
      commitSha: push.after,
      commitMessage: commit?.message ?? null,
      commitAuthor: commit?.author.name ?? null,
      // GitHub sends a local offset; we store UTC.
      commitAt: commit ? new Date(commit.timestamp).toISOString() : null,
    });
  }

  if (event === 'pull_request') {
    const pr = parse(pullRequestPayload, payload);
    if (!PR_ACTIONS.includes(pr.action)) return null;
    const { head, base: target, title, merged } = pr.pull_request;
    return parse(githubEventJobSchema, {
      type: 'pull_request',
      deliveryId,
      installationId: pr.installation.id,
      repoId: pr.repository.id,
      repoFullName: pr.repository.full_name,
      branch: head.ref,
      commitSha: head.sha,
      action: pr.action,
      prNumber: pr.number,
      baseBranch: target.ref,
      title,
      merged: merged ?? false,
      fromFork: head.repo?.id !== pr.repository.id,
    });
  }

  return null;
}
