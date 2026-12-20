import { z } from 'zod';
import { dateTimeSchema, idSchema } from './fields';

// T08: the contract between the webhook (producer) and whoever consumes the queue.
export const GITHUB_EVENTS_QUEUE = 'github-events';

const common = {
  deliveryId: z.string().min(1),
  installationId: idSchema,
  repoId: idSchema,
  repoFullName: z.string(),
  branch: z.string(),
  commitSha: z.string().regex(/^[0-9a-f]{40}$/),
};

export const githubPushJobSchema = z.object({
  type: z.literal('push'),
  ...common,
  commitMessage: z.string().nullable(),
  commitAuthor: z.string().nullable(),
  commitAt: dateTimeSchema.nullable(),
});

export const githubPullRequestJobSchema = z.object({
  type: z.literal('pull_request'),
  ...common,
  action: z.enum(['opened', 'synchronize', 'reopened', 'closed']),
  prNumber: idSchema,
  baseBranch: z.string(),
  title: z.string(),
  merged: z.boolean(),
  /** The code comes from another repo: treat it as untrusted. */
  fromFork: z.boolean(),
});

export const githubEventJobSchema = z.discriminatedUnion('type', [
  githubPushJobSchema,
  githubPullRequestJobSchema,
]);
