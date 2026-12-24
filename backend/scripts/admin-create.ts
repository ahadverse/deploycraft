import '../src/core/load-env';
import { parseArgs } from 'node:util';
import { adminPasswordSchema } from '@deploycraft/shared';
import { z } from 'zod';
import { prisma } from '@/core/db';
import { generatePassword } from '@/core/password';
import { AdminAuthService } from '@/modules/admin/admin-auth.service';

// Creates a super admin account for the admin app, or sets a new password for an admin.
// The admin login is separate from the user login: these accounts never sign in with Google/GitHub.

const usage = `Usage:
  pnpm admin:create --email <email> --name "<name>" [--password <password>]
  pnpm admin:create --email <email> --reset-password [--password <password>]

Leave out --password to get a strong random one, shown once.`;

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    name: { type: 'string' },
    password: { type: 'string' },
    'reset-password': { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
});

function fail(message: string): never {
  console.error(`${message}\n\n${usage}`);
  process.exit(1);
}

if (values.help) {
  console.log(usage);
  process.exit(0);
}

const email = z.string().trim().toLowerCase().pipe(z.email()).safeParse(values.email);
if (!email.success) fail('Give a valid --email.');

const password = values.password ?? generatePassword();
const passwordCheck = adminPasswordSchema.safeParse(password);
if (!passwordCheck.success) fail(passwordCheck.error.issues[0]?.message ?? 'Weak password.');

try {
  if (values['reset-password']) {
    const credential = await prisma.adminCredential.findUnique({ where: { email: email.data } });
    if (!credential) fail(`No admin account uses ${email.data}.`);
    await AdminAuthService.setPassword(credential.userId, password);
    console.log(`New password set for ${email.data}. Their open sessions have ended.`);
  } else {
    const name = values.name?.trim();
    if (!name) fail('Give a --name.');
    await AdminAuthService.createAccount({
      name,
      email: email.data,
      password,
      role: 'SUPER_ADMIN',
    });
    console.log(`Super admin created: ${email.data}`);
  }
  if (!values.password) {
    console.log(`Password: ${password}\nKeep it somewhere safe; it is not shown again.`);
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
} finally {
  await prisma.$disconnect();
}
