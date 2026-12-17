import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { config } from './config';
import { AppError } from './errors/app-error';

// T10: env var values at rest, stored as v1.<iv>.<tag>.<ciphertext> (base64 parts).
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

let cachedKey: Buffer | undefined;

const notConfigured = (message: string, cause?: unknown) =>
  new AppError(503, 'SECRETS_NOT_CONFIGURED', message, undefined, { cause });

function encryptionKey(): Buffer {
  if (cachedKey) return cachedKey;
  if (!config.SECRETS_KEY_FILE) throw notConfigured('SECRETS_KEY_FILE is not set');

  let hex: string;
  try {
    hex = readFileSync(config.SECRETS_KEY_FILE, 'utf8').trim();
  } catch (error) {
    throw notConfigured('The encryption key file cannot be read', error);
  }
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    throw notConfigured('The encryption key must be 64 hex characters');
  }
  cachedKey = Buffer.from(hex, 'hex');
  return cachedKey;
}

export function encryptSecret(plaintext: string): string {
  // A new IV every time: GCM breaks if one is reused with the same key.
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, encryptionKey(), iv, { authTagLength: TAG_BYTES });
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64'));
  return ['v1', ...parts].join('.');
}

/** Throws when the value was changed, or was written with another key. */
export function decryptSecret(stored: string): string {
  const [version, iv, tag, data, ...rest] = stored.split('.');
  if (version !== 'v1' || !iv || !tag || data === undefined || rest.length > 0) {
    throw new Error('Not an encrypted value');
  }
  const decipher = createDecipheriv(ALGORITHM, encryptionKey(), Buffer.from(iv, 'base64'), {
    authTagLength: TAG_BYTES,
  });
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(data, 'base64'), decipher.final()]).toString('utf8');
}
