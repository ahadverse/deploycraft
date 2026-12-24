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

export type DoraMetrics = {
  deploymentFrequency: number;
  leadTimeSeconds: number | null;
  changeFailureRate: number;
  mttrSeconds: number | null;
};

export type UsageDaily = {
  id: number;
  projectId: number;
  date: string;
  buildMinutes: number;
  bandwidth: string;
  cpuSeconds: string;
  memoryMbAvg: number;
  storage: string;
};

export type UsageHourly = {
  id: string;
  projectId: number;
  hour: string;
  requests: number;
  s2xx: number;
  s4xx: number;
  s5xx: number;
  bytes: string;
  p95Ms: number;
};

export type UsageResponse = {
  daily: UsageDaily[];
  hourly: UsageHourly[];
};

export const listProjects = () => apiFetchPage<ProjectOption>('/projects?limit=100');

export const listEnvironments = (projectId: number) =>
  apiFetch<EnvironmentOption[]>(`/projects/${projectId}/environments`);

export const getDora = (projectId: number, environmentId: number, from: string, to: string) =>
  apiFetch<DoraMetrics>(
    `/projects/${projectId}/analytics/dora?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&environmentIds=${environmentId}`,
  );

export const getUsage = (projectId: number, from: string, to: string) =>
  apiFetch<UsageResponse>(
    `/projects/${projectId}/analytics/usage?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  );