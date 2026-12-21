import { createSecretMasker } from '@/core/secret-mask';
import { decryptSecret } from '@/core/secrets';
import type { EnvVar } from '@/generated/prisma/client';

/**
 * T10: what a build step needs from an environment's variables. Give `env` to that step only,
 * never as a Docker ARG or ENV (both stay in the image), and pass its output through `mask`.
 */
export function prepareBuildEnv(vars: Pick<EnvVar, 'key' | 'valueEncrypted' | 'isSecret'>[]) {
  const decrypted = vars.map(({ key, valueEncrypted, isSecret }) => ({
    key,
    value: decryptSecret(valueEncrypted),
    isSecret,
  }));

  return {
    env: Object.fromEntries(decrypted.map(({ key, value }) => [key, value])),
    mask: createSecretMasker(decrypted.filter((v) => v.isSecret).map((v) => v.value)),
  };
}
