import type { z } from 'zod';
import type { githubEventJobSchema } from '../schemas/github-event';

export type GithubEventJob = z.infer<typeof githubEventJobSchema>;
