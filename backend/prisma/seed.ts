import { PrismaPg } from '@prisma/adapter-pg';
import '../src/core/load-env';
import { PrismaClient } from '../src/generated/prisma/client';

// Own client, so seeding does not need the API's auth settings.
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const plans = [
    {
      name: 'Free',
      maxProjects: 3,
      buildMinutes: 300,
      bandwidthGb: 10,
      memoryMb: 512,
      cpu: 0.5,
    },
    {
      name: 'Pro',
      maxProjects: 20,
      buildMinutes: 3000,
      bandwidthGb: 100,
      memoryMb: 2048,
      cpu: 2.0,
    },
    {
      name: 'Enterprise',
      maxProjects: 100,
      buildMinutes: 30000,
      bandwidthGb: 1000,
      memoryMb: 8192,
      cpu: 8.0,
    },
  ];

  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { name: plan.name },
      update: {}, // only creates missing plans
      create: plan,
    });
  }

  console.log(' Seeded plans: Free, Pro, Enterprise');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
