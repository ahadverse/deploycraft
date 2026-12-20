import { createHmac, timingSafeEqual } from 'node:crypto';

/** Checks the X-Hub-Signature-256 header against the exact bytes GitHub sent. */
export function isValidGithubSignature(
  secret: string,
  rawBody: Buffer,
  signature: string | undefined,
): boolean {
  const expected = Buffer.from(
    `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`,
  );
  const received = Buffer.from(signature ?? '');
  return received.length === expected.length && timingSafeEqual(received, expected);
}
