import { Input } from '@deploycraft/ui';
import type { AdminAuditFilters } from './api';

const selectClassName = 'h-9 rounded-md border bg-background px-3 text-sm';

type AuditFiltersProps = {
  filters: AdminAuditFilters;
  onChange: (filters: AdminAuditFilters) => void;
};

export function AuditFilters({ filters, onChange }: AuditFiltersProps) {
  const update = (patch: Partial<AdminAuditFilters>) =>
    onChange({ ...filters, ...patch, page: 1 });

  return (
    <div className="flex flex-wrap gap-2">
      <Input
        placeholder="Action"
        value={filters.action ?? ''}
        onChange={(event) => update({ action: event.target.value })}
        className="w-44"
      />
      <Input
        placeholder="Project ID"
        value={filters.project ?? ''}
        onChange={(event) => update({ project: event.target.value })}
        className="w-32"
      />
      <Input
        placeholder="Actor ID"
        value={filters.actor ?? ''}
        onChange={(event) => update({ actor: event.target.value })}
        className="w-32"
      />
      <select
        aria-label="Admin action"
        className={selectClassName}
        value={filters.isAdmin ?? ''}
        onChange={(event) => update({ isAdmin: event.target.value })}
      >
        <option value="">All actors</option>
        <option value="true">Admin only</option>
        <option value="false">User only</option>
      </select>
      <Input
        type="date"
        value={filters.from ?? ''}
        onChange={(event) => update({ from: event.target.value })}
        className="w-40"
      />
      <Input
        type="date"
        value={filters.to ?? ''}
        onChange={(event) => update({ to: event.target.value })}
        className="w-40"
      />
    </div>
  );
}