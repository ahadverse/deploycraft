import * as shared from '@deploycraft/shared';
import { describe, expect, it } from 'vitest';
import * as database from '@/generated/prisma/enums';

describe('shared enums', () => {
  it.each(Object.entries(database))('%s matches the database', (name, values) => {
    const key = `${name[0]!.toLowerCase()}${name.slice(1)}Schema`;
    const schema = (shared as unknown as Record<string, { options: string[] }>)[key];
    expect(schema?.options.toSorted()).toEqual(Object.values(values).toSorted());
  });
});
