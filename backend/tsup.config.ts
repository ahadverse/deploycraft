import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { server: 'src/server.ts', 'worker/index': 'src/worker/index.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node24',
  clean: true,
  sourcemap: true,
  noExternal: [/^@deploycraft\//],
});
