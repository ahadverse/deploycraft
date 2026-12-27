import { Label, Select } from '@deploycraft/ui';
import type { EnvironmentOption, ProjectOption } from './api';

type AnalyticsFiltersProps = {
  projects: ProjectOption[];
  environments: EnvironmentOption[];
  projectId: number;
  environmentId: number;
  period: number;
  onProjectChange: (id: string) => void;
  onEnvironmentChange: (id: string) => void;
  onPeriodChange: (period: number) => void;
};

export function AnalyticsFilters({
  projects,
  environments,
  projectId,
  environmentId,
  period,
  onProjectChange,
  onEnvironmentChange,
  onPeriodChange,
}: AnalyticsFiltersProps) {
  return (
    <div className="flex flex-wrap gap-3">
      <div className="min-w-0 max-w-full space-y-1.5">
        <Label htmlFor="analytics-project">Project</Label>
        <Select
          id="analytics-project"
          value={projectId || ''}
          onChange={(event) => onProjectChange(event.target.value)}
        >
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </Select>
      </div>
      <div className="min-w-0 max-w-full space-y-1.5">
        <Label htmlFor="analytics-environment">Environment</Label>
        <Select
          id="analytics-environment"
          value={environmentId || ''}
          onChange={(event) => onEnvironmentChange(event.target.value)}
        >
          {environments.map((environment) => (
            <option key={environment.id} value={environment.id}>
              {environment.name}
            </option>
          ))}
        </Select>
      </div>
      <div className="min-w-0 max-w-full space-y-1.5">
        <Label htmlFor="analytics-period">Period</Label>
        <Select
          id="analytics-period"
          value={period}
          onChange={(event) => onPeriodChange(Number(event.target.value))}
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </Select>
      </div>
    </div>
  );
}
