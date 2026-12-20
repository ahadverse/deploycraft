import { afterEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  auditLog: {
    findMany: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
  },
}));

vi.mock('@/core/db', () => ({ prisma: db }));

import { AuditService } from '@/modules/audit/audit.service';

afterEach(() => {
  vi.clearAllMocks();
});

describe('audit log access', () => {
  it('scopes regular users and sub-admins to their own audit records', async () => {
    for (const role of ['USER', 'SUB_ADMIN'] as const) {
      await AuditService.listAuditLogs({ userId: 7, role }, { page: 1, limit: 20 }, {});
      expect(db.auditLog.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: { ownerId: 7 } }),
      );
      vi.clearAllMocks();
    }
  });

  it('allows only super admins to query audit records across owners', async () => {
    await AuditService.listAuditLogs(
      { userId: 7, role: 'SUPER_ADMIN' },
      { page: 1, limit: 20 },
      {},
    );

    expect(db.auditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
  });
});
