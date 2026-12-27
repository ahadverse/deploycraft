export interface CreateAuditLogInput {
  actorId: number | null;
  ownerId?: number | null;
  projectId?: number | null;
  isAdmin: boolean;
  action: string;
  resourceType: string;
  resourceId?: number | bigint | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
}

export interface VerifyChainResult {
  valid: boolean;
  checked: number;
  brokenAt?: bigint;
  reason?: string;
}

export interface ListAuditFilters {
  project?: number;
  action?: string;
  from?: string;
  to?: string;
}
