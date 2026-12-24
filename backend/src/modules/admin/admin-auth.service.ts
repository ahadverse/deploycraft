import { prisma } from '@/core/db';
import { AppError, conflict, forbidden, unauthorized } from '@/core/errors/app-error';
import { jwtUtils } from '@/core/jwt';
import { hashPassword, verifyDecoy, verifyPassword } from '@/core/password';
import { Prisma } from '@/generated/prisma/client';
import { loadAdmin } from '@/modules/auth';

// The admin login: email + password, apart from the user login (Google/GitHub).

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;

const wrongCredentials = () => unauthorized('Email or password is incorrect');

const profile = (admin: NonNullable<Awaited<ReturnType<typeof loadAdmin>>>) => ({
  id: admin.id,
  name: admin.name,
  email: admin.email,
  role: admin.role,
  permissions: admin.areas,
});

/** Checks the email and password; a run of wrong passwords locks the account for a while. */
const login = async (email: string, password: string) => {
  const credential = await prisma.adminCredential.findUnique({ where: { email } });
  if (!credential) {
    await verifyDecoy(password);
    throw wrongCredentials();
  }

  const now = new Date();
  if (credential.lockedUntil && credential.lockedUntil > now) {
    const minutes = Math.ceil((credential.lockedUntil.getTime() - now.getTime()) / 60_000);
    throw new AppError(
      429,
      'TOO_MANY_ATTEMPTS',
      `Too many failed sign-in attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
    );
  }

  if (!(await verifyPassword(password, credential.passwordHash))) {
    const attempts = credential.failedAttempts + 1;
    const locked = attempts >= MAX_FAILED_ATTEMPTS;
    await prisma.adminCredential.update({
      where: { userId: credential.userId },
      data: {
        failedAttempts: locked ? 0 : attempts,
        lockedUntil: locked ? new Date(now.getTime() + LOCK_MINUTES * 60_000) : null,
      },
    });
    throw wrongCredentials();
  }

  const admin = await loadAdmin(credential.userId);
  if (!admin) throw forbidden('This admin account is disabled');

  await prisma.adminCredential.update({
    where: { userId: credential.userId },
    data: { failedAttempts: 0, lockedUntil: null, lastLoginAt: now },
  });
  return { token: await jwtUtils.signAdmin(admin.id), admin: profile(admin) };
};

const me = async (userId: number) => {
  const admin = await loadAdmin(userId);
  if (!admin) throw unauthorized('Admin sign-in required');
  return profile(admin);
};

/** Changes the caller's password; every other session of theirs ends. Returns a fresh session. */
const changePassword = async (userId: number, currentPassword: string, newPassword: string) => {
  const credential = await prisma.adminCredential.findUnique({ where: { userId } });
  if (!credential) throw unauthorized('Admin sign-in required');
  if (!(await verifyPassword(currentPassword, credential.passwordHash))) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Current password is incorrect', [
      { path: 'currentPassword', message: 'Current password is incorrect' },
    ]);
  }
  await setPassword(userId, newPassword);
  return jwtUtils.signAdmin(userId);
};

/** Sets a new password, unlocks the account and ends its sessions. */
const setPassword = async (userId: number, password: string) => {
  await prisma.adminCredential.update({
    where: { userId },
    data: {
      passwordHash: await hashPassword(password),
      passwordChangedAt: new Date(),
      failedAttempts: 0,
      lockedUntil: null,
    },
  });
};

/** A new admin account: its own user row (no Google/GitHub link) and admin sign-in. */
const createAccount = async (input: {
  name: string;
  email: string;
  password: string;
  role: 'SUPER_ADMIN' | 'SUB_ADMIN';
  permissions?: string[];
}) => {
  const plan = await prisma.plan.findFirst({ orderBy: { id: 'asc' }, select: { id: true } });
  if (!plan) throw conflict('Create a plan first');
  try {
    return await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        platformRole: input.role,
        planId: plan.id,
        adminCredential: {
          create: { email: input.email, passwordHash: await hashPassword(input.password) },
        },
        ...(input.role === 'SUB_ADMIN' && {
          adminPermission: { create: { areas: input.permissions ?? [] } },
        }),
      },
      select: { id: true },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw conflict('An admin with this email already exists');
    }
    throw error;
  }
};

export const AdminAuthService = { login, me, changePassword, setPassword, createAccount };
