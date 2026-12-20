import { SignJWT, jwtVerify } from 'jose';
import { config } from './config';
import type { PlatformRole } from '@/generated/prisma/enums';

export type JwtPayload = {
  userId: number;
  role: PlatformRole;
};

const jwtSecret = new TextEncoder().encode(config.JWT_SECRET);

const sign = async (payload: JwtPayload): Promise<string> => {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(jwtSecret);
};

const verify = async (token: string): Promise<JwtPayload> => {
  const { payload } = await jwtVerify(token, jwtSecret);
  return {
    userId: payload.userId as number,
    role: payload.role as PlatformRole,
  };
};

export const jwtUtils = {
  sign,
  verify,
};
