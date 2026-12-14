import { defineConfig } from 'prisma/config';
import './src/core/load-env';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url: process.env.DATABASE_URL ?? 'postgresql://localhost:5432/deploycraft',
  },
});
