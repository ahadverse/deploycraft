import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';
import { config } from './config';

const adapter = new PrismaPg({
  connectionString: config.DATABASE_URL,
  connectionTimeoutMillis: 5_000,
});

/** Use from a module's repository files only. */
export const prisma = new PrismaClient({ adapter });

export async function pingDatabase() {
  await prisma.$queryRaw`SELECT 1`;
}
