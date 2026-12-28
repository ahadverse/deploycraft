import { apiFetch } from '@deploycraft/api-client';

export type DomainStatus = 'PENDING' | 'VERIFIED' | 'ACTIVE' | 'FAILED';

export interface DnsRecord {
  type: 'TXT' | 'CNAME' | 'A';
  /** The full name. */
  name: string;
  /** What to type at the DNS provider, which adds the domain itself. */
  host: string;
  value: string;
  state?: 'ok' | 'missing' | 'wrong';
  found?: string[];
}

export interface DomainRow {
  id: number;
  projectId: number;
  environmentId: number | null;
  environment: { name: string } | null;
  hostname: string;
  redirectTo: string | null;
  status: DomainStatus;
  verifiedAt: string | null;
  createdAt: string;
  records: DnsRecord[];
}

export type VerifyResult = DomainRow & { verified: boolean };

export const listDomains = (projectId: number) =>
  apiFetch<DomainRow[]>(`/projects/${projectId}/domains`);

export const addDomain = (projectId: number, hostname: string, environmentId: number) =>
  apiFetch<DomainRow>(`/projects/${projectId}/domains`, {
    method: 'POST',
    body: JSON.stringify({ hostname, environmentId }),
  });

export const verifyDomain = (id: number) =>
  apiFetch<VerifyResult>(`/domains/${id}/verify`, { method: 'POST' });

export const updateDomain = (
  id: number,
  body: { environmentId?: number; redirectTo?: string | null },
) => apiFetch<DomainRow>(`/domains/${id}`, { method: 'PATCH', body: JSON.stringify(body) });

export const deleteDomain = (id: number) => apiFetch<void>(`/domains/${id}`, { method: 'DELETE' });

/** Changes the first part of the project's own address. Refused when another project has it. */
export const changeAddress = (projectId: number, slug: string) =>
  apiFetch(`/projects/${projectId}`, { method: 'PATCH', body: JSON.stringify({ slug }) });
