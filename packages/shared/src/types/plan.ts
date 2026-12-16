import type { Id } from './common';

export interface Plan {
  id: Id;
  name: string;
  maxProjects: number;
  buildMinutes: number;
  bandwidthGb: number;
  memoryMb: number;
  cpu: number;
}