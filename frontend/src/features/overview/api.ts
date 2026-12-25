import { apiFetch } from '@deploycraft/api-client';

export type Overview = {
  projects: number;
  deploymentsToday: { total: number; succeeded: number; failed: number; inProgress: number };
  openIncidents: number;
  recentDeployments: {
    id: number;
    status: string;
    branch: string;
    commitSha: string;
    commitMessage: string | null;
    trigger: string;
    createdAt: string;
    project: { id: number; name: string };
    environment: { name: string };
  }[];
  recentReleases: {
    id: number;
    version: string;
    title: string | null;
    status: string;
    publishedAt: string | null;
    createdAt: string;
    project: { id: number; name: string };
  }[];
};

/** Counts "today" from local midnight, in the user's own time zone. */
export function getOverview() {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  return apiFetch<Overview>(`/me/overview?since=${encodeURIComponent(midnight.toISOString())}`);
}
