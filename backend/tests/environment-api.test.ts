import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  createEnvironmentSchema,
  saveEnvSchema,
  updateEnvironmentSchema,
} from '@deploycraft/shared';
import { createApp } from '@/app';

describe('environment API schemas', () => {
  it('accepts environment create and update payloads', () => {
    expect(createEnvironmentSchema.parse({ name: 'staging', branch: 'develop' })).toEqual({
      name: 'staging',
      branch: 'develop',
    });
    expect(updateEnvironmentSchema.parse({ branch: 'release' }).branch).toBe('release');
  });

  it('rejects empty updates and duplicate environment variable keys', () => {
    expect(updateEnvironmentSchema.safeParse({}).success).toBe(false);
    expect(
      saveEnvSchema.safeParse({
        variables: [
          { key: 'API_URL', value: 'https://example.com', isSecret: false },
          { key: 'API_URL', value: 'https://other.example.com', isSecret: false },
        ],
      }).success,
    ).toBe(false);
  });
});

describe('environment API authentication', () => {
  it('requires authentication for environment CRUD and variable routes', async () => {
    const app = createApp();
    const cases = [
      ['get', '/api/v1/projects/1/environments'],
      ['get', '/api/v1/environments/1'],
      ['post', '/api/v1/projects/1/environments'],
      ['patch', '/api/v1/environments/1'],
      ['delete', '/api/v1/environments/1'],
      ['get', '/api/v1/environments/1/env-vars'],
      ['put', '/api/v1/environments/1/env-vars'],
    ] as const;

    for (const [method, path] of cases) {
      const response = await request(app)
        [method](path)
        .send(
          method === 'post'
            ? { name: 'staging', branch: 'develop' }
            : method === 'patch'
              ? { branch: 'release' }
              : {},
        );
      expect(response.status).toBe(401);
    }
  });
});
