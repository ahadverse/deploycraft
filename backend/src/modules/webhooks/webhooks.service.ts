import { config } from '@/core/config';
import { AppError, badRequest, unauthorized } from '@/core/errors/app-error';
import { enqueueGithubEvent } from '@/core/queue';
import { toGithubEventJob } from './github-event';
import { isValidGithubSignature } from './github-signature';

export interface GithubDelivery {
  /** X-Hub-Signature-256 */
  signature: string | undefined;
  /** X-GitHub-Event */
  event: string | undefined;
  /** X-GitHub-Delivery */
  deliveryId: string | undefined;
  /** The body as received. A re-serialised body would not match the signature. */
  rawBody: Buffer;
}

/** Verifies one webhook delivery and queues it. The HTTP route (T09) only has to call this. */
export async function handleGithubDelivery(
  { signature, event, deliveryId, rawBody }: GithubDelivery,
  enqueue = enqueueGithubEvent,
): Promise<{ queued: boolean }> {
  const secret = config.GITHUB_WEBHOOK_SECRET;
  if (!secret) {
    throw new AppError(503, 'GITHUB_APP_NOT_CONFIGURED', 'GitHub webhook secret is not set');
  }
  // Signature first: nothing in an unsigned request is read.
  if (!isValidGithubSignature(secret, rawBody, signature)) {
    throw unauthorized('Invalid webhook signature');
  }
  if (!event || !deliveryId) throw badRequest('Missing GitHub headers');

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw badRequest('Webhook body is not JSON');
  }

  const job = toGithubEventJob(event, deliveryId, payload);
  if (job) await enqueue(job);
  return { queued: job !== null };
}
