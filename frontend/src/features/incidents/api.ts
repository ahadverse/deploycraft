import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import type { Incident, Project, Release } from '@deploycraft/shared';

export const severities = ['SEV1', 'SEV2', 'SEV3', 'SEV4'];
export const statuses = ['OPEN', 'INVESTIGATING', 'MITIGATED', 'RESOLVED', 'CLOSED'];

export type IncidentRow = Incident & { environment: { name: string } };
export type Env = { id: number; name: string };
export type Dep = { id: number; environmentId: number; commitSha: string; status: string };

export const listProjects = () => apiFetchPage<Project>('/projects?limit=100');
export const listIncidents = (projectId: number, query: string) =>
    apiFetchPage<IncidentRow>(`/projects/${projectId}/incidents?${query}`);
export const listEnvironments = (projectId: number) =>
    apiFetch<Env[]>(`/projects/${projectId}/environments`);
export const listDeployments = (projectId: number) =>
    apiFetchPage<Dep>(`/projects/${projectId}/deployments?limit=100`);
export const listReleases = (projectId: number) =>
    apiFetchPage<Release>(`/projects/${projectId}/releases?limit=100`); 
// T33
export type IncidentEventRow = {
    id: number;
    type: string;
    message: string;
    createdAt: string;
    createdBy: { id: number; name: string | null; avatar: string | null };
};
export const listIncidentEvents = (id: number) => apiFetch<IncidentEventRow[]>(`/incidents/${id}/events`);
export const addIncidentComment = (id: number, message: string) =>
    apiFetch<IncidentEventRow>(`/incidents/${id}/events`, {
        method: 'POST',
        body: JSON.stringify({ message }),
    });
