import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// A module may import only the modules listed for it, and only through their index.
const moduleDependencies = {
  auth: [],
  projects: ['auth'],
  deployments: ['auth', 'projects'],
  releases: ['auth', 'projects', 'deployments'],
  incidents: ['auth', 'projects', 'deployments', 'releases', 'notifications'],
  domains: ['auth', 'projects'],
  crons: ['auth', 'projects'],
  webhooks: ['auth', 'projects', 'deployments'],
  notifications: ['auth'],
  audit: ['auth'],
};
// Top modules may read from everything; nothing may import them.
const topModules = ['admin', 'analytics', 'overview'];
const allModules = [...Object.keys(moduleDependencies), ...topModules];

const restrict = (patterns) => ({
  'no-restricted-imports': ['error', { patterns }],
});

const moduleBoundaries = allModules.map((name) => {
  const allowed = moduleDependencies[name] ?? Object.keys(moduleDependencies);
  const notAllowed = allowed.length
    ? `^@/modules/(?!(?:${allowed.join('|')})$)[^/]+$`
    : '^@/modules/';
  return {
    files: [`backend/src/modules/${name}/**/*.ts`],
    rules: restrict([
      { regex: '^\\.\\./', message: 'Leave a module folder only through the @/ alias.' },
      { regex: '^@/modules/[^/]+/.+', message: 'Import a module only through its index.' },
      {
        regex: notAllowed,
        message: `"${name}" may import only: ${allowed.join(', ') || 'no module'}.`,
      },
      { regex: '^@/worker(/|$)', message: 'API modules must not import worker (Docker) code.' },
    ]),
  };
});

export default defineConfig([
  globalIgnores([
    '**/node_modules/**',
    '**/dist/**',
    '**/.next/**',
    '**/src/generated/**',
    '**/next-env.d.ts',
  ]),
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['**/*.{ts,tsx,mjs}'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      // Express handlers and framework hooks are often async without an await.
      '@typescript-eslint/require-await': 'off',
    },
  },
  {
    files: ['{frontend,admin,packages}/**/*.{ts,tsx}'],
    ...reactHooks.configs.flat.recommended,
  },
  {
    files: ['frontend/**/*.{ts,tsx}'],
    ...nextPlugin.configs['core-web-vitals'],
    settings: { next: { rootDir: 'frontend' } },
  },
  {
    files: ['{frontend,admin}/src/**/*.{ts,tsx}'],
    rules: restrict([
      { regex: '^@/features/[^/]+/.+', message: 'Import a feature only through its index.' },
    ]),
  },
  {
    files: ['backend/src/core/**/*.ts'],
    rules: restrict([
      { regex: '(^@/|^(\\.\\./)+)modules/', message: 'core must not depend on modules.' },
    ]),
  },
  ...moduleBoundaries,
  {
    // Vitest matchers (expect.objectContaining …) are typed any.
    files: ['backend/tests/**/*.ts'],
    rules: { '@typescript-eslint/no-unsafe-assignment': 'off' },
  },
  { files: ['**/*.{js,mjs,cjs}'], ...tseslint.configs.disableTypeChecked },
  prettier,
]);
