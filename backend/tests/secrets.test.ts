import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSecretMasker } from '@/core/secret-mask';
import { decryptSecret, encryptSecret } from '@/core/secrets';
import { prepareBuildEnv } from '@/worker/core';

// The key file must be named before config is loaded.
const { otherKeyFile } = await vi.hoisted(async () => {
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(`${tmpdir()}/deploycraft-secrets-`);
  writeFileSync(`${dir}/key`, `${'ab'.repeat(32)}\n`);
  writeFileSync(`${dir}/other-key`, 'cd'.repeat(32));
  process.env.SECRETS_KEY_FILE = `${dir}/key`;
  return { otherKeyFile: `${dir}/other-key` };
});

/** A fresh copy of the module, which reads its key again. */
async function secretsWithKeyFile(path: string) {
  vi.resetModules();
  vi.stubEnv('SECRETS_KEY_FILE', path);
  return import('@/core/secrets');
}

afterEach(() => vi.unstubAllEnvs());

describe('secret encryption (T10)', () => {
  it('gives back what was encrypted', () => {
    for (const value of ['postgres://u:p@db/app', '', 'বাংলা\ntwo lines']) {
      expect(decryptSecret(encryptSecret(value))).toBe(value);
    }
  });

  it('never stores the same text twice, or the plain value', () => {
    const first = encryptSecret('s3cret-value');
    expect(first).not.toBe(encryptSecret('s3cret-value'));
    expect(first).not.toContain('s3cret-value');
  });

  it('refuses a changed value or a shortened tag', () => {
    const [version, iv, tag, data] = encryptSecret('s3cret-value').split('.');
    const changed = Buffer.from(data!, 'base64');
    changed[0]! ^= 1;
    const shortTag = Buffer.from(tag!, 'base64').subarray(0, 4).toString('base64');

    expect(() => decryptSecret([version, iv, tag, changed.toString('base64')].join('.'))).toThrow();
    expect(() => decryptSecret([version, iv, shortTag, data].join('.'))).toThrow();
    expect(() => decryptSecret('plain text')).toThrow('Not an encrypted value');
  });

  it('cannot be read with another key', async () => {
    const stored = encryptSecret('s3cret-value');
    const other = await secretsWithKeyFile(otherKeyFile);
    expect(() => other.decryptSecret(stored)).toThrow();
  });

  it('says so when there is no key', async () => {
    const unset = await secretsWithKeyFile('');
    expect(() => unset.encryptSecret('x')).toThrow('SECRETS_KEY_FILE is not set');
  });
});

describe('log masking (T10)', () => {
  it('masks every occurrence', () => {
    const mask = createSecretMasker(['s3cret']);
    expect(mask('a=s3cret b=s3cret')).toBe('a=*** b=***');
  });

  it('leaves no tail when two secrets overlap', () => {
    const mask = createSecretMasker(['abcdef', 'defghi']);
    expect(mask('[abcdefghi]')).toBe('[***]');
  });

  it('masks each line of a multi-line secret', () => {
    const mask = createSecretMasker(['-----BEGIN KEY-----\nMIIEvQIBADAN\n-----END KEY-----']);
    expect(mask('  MIIEvQIBADAN')).toBe('  ***');
  });

  it('masks a value written into JSON or a URL', () => {
    const secret = 'p@ss "w/rd"';
    const mask = createSecretMasker([secret]);
    expect(mask(JSON.stringify({ password: secret }))).toBe('{"password":"***"}');
    expect(mask(`?pw=${encodeURIComponent(secret)}`)).toBe('?pw=***');
  });

  it('leaves very short values alone', () => {
    expect(createSecretMasker(['1', ''])('step 1 of 3')).toBe('step 1 of 3');
  });
});

describe('build env (T10)', () => {
  it('decrypts every variable and masks only the secret ones', () => {
    const { env, mask } = prepareBuildEnv([
      { key: 'API_KEY', valueEncrypted: encryptSecret('sk-live-123456'), isSecret: true },
      { key: 'SITE_NAME', valueEncrypted: encryptSecret('my-site'), isSecret: false },
    ]);

    expect(env).toEqual({ API_KEY: 'sk-live-123456', SITE_NAME: 'my-site' });
    expect(mask('building my-site with sk-live-123456')).toBe('building my-site with ***');
  });
});
