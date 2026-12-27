import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import type { AdminReportRow } from '@deploycraft/shared';

export const listReports = (query: string) =>
  apiFetchPage<AdminReportRow>(`/admin/reports?${query}`);

export const decideReport = (id: number, decision: 'resolve' | 'dismiss', note: string) =>
  apiFetch<AdminReportRow>(`/admin/reports/${id}/${decision}`, {
    method: 'POST',
    body: JSON.stringify({ note: note.trim() || null }),
  });
