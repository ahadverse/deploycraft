import { apiFetch, apiFetchPage } from '@deploycraft/api-client';

export type ProjectOption = {
  id: number;
  name: string;
};

export type EnvironmentOption = {
  id: number;
  name: string;
  branch: string;
};

export type CronJobItem = {
  id: number;
  environmentId: number;
  schedule: string;
  target: string;
  enabled: boolean;
  lastRunAt: string | null;
  lastStatus: 'RUNNING' | 'SUCCESS' | 'FAILED' | null;
};

export type CronRunItem = {
  id: string;
  cronJobId: number;
  status: 'RUNNING' | 'SUCCESS' | 'FAILED';
  startedAt: string;
  finishedAt: string | null;
  output: string | null;
};

export const listProjects = () => apiFetchPage<ProjectOption>('/projects?limit=100');

export const listEnvironments = (projectId: number) =>
  apiFetch<EnvironmentOption[]>(`/projects/${projectId}/environments`);

export const listCrons = (environmentId: number) =>
  apiFetch<CronJobItem[]>(`/environments/${environmentId}/crons`);

export const createCron = (environmentId: number, data: { schedule: string; target: string }) =>
  apiFetch<CronJobItem>(`/environments/${environmentId}/crons`, {
    method: 'POST',
    body: JSON.stringify(data),
  });

export const updateCron = (cronId: number, data: { schedule?: string; enabled?: boolean }) =>
  apiFetch<CronJobItem>(`/crons/${cronId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });

export const deleteCron = (cronId: number) =>
  apiFetch<void>(`/crons/${cronId}`, { method: 'DELETE' });

export const listCronRuns = (cronId: number) =>
  apiFetchPage<CronRunItem>(`/crons/${cronId}/runs?limit=20`);
