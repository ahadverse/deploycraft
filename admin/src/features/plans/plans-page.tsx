import type { AdminPlanRow } from '@deploycraft/shared';
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from '@deploycraft/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Icon } from '@/components/icons';
import { Spinner } from '@/components/loading';
import {
  DataTable,
  ListToolbar,
  Pagination,
  useListParams,
  useListQuery,
  type Column,
} from '@/components/list';
import { IconAction, RowActions } from '@/components/icon-action';
import { PageHeader } from '@/components/page-header';
import { createPlan, deletePlan, listPlans, updatePlan, type PlanInput } from './api';

const KEY = ['admin', 'plans'];

const FIELDS = [
  { key: 'maxProjects', label: 'Max projects', step: '1' },
  { key: 'buildMinutes', label: 'Build minutes / month', step: '1' },
  { key: 'bandwidthGb', label: 'Bandwidth (GB)', step: '1' },
  { key: 'memoryMb', label: 'Memory (MB)', step: '1' },
  { key: 'cpu', label: 'CPU (cores)', step: '0.25' },
] as const;
type LimitKey = (typeof FIELDS)[number]['key'];
type Form = { name: string } & Record<LimitKey, string>;

const EMPTY: Form = {
  name: '',
  maxProjects: '',
  buildMinutes: '',
  bandwidthGb: '',
  memoryMb: '',
  cpu: '',
};
const toForm = (p: AdminPlanRow): Form => ({
  name: p.name,
  maxProjects: String(p.maxProjects),
  buildMinutes: String(p.buildMinutes),
  bandwidthGb: String(p.bandwidthGb),
  memoryMb: String(p.memoryMb),
  cpu: String(p.cpu),
});

/** The same rules as the API: a name, whole positive limits, and CPU above 0 and below 100. */
function validate(form: Form): { data?: PlanInput; errors: Partial<Record<keyof Form, string>> } {
  const errors: Partial<Record<keyof Form, string>> = {};
  if (!form.name.trim()) errors.name = 'Enter a name';
  else if (form.name.trim().length > 50) errors.name = 'At most 50 characters';
  const numbers = {} as Record<LimitKey, number>;
  for (const { key } of FIELDS) {
    const value = Number(form[key]);
    if (form[key].trim() === '' || !Number.isFinite(value) || value <= 0)
      errors[key] = 'Must be above 0';
    else if (key !== 'cpu' && !Number.isInteger(value)) errors[key] = 'Whole number';
    else if (key === 'cpu' && value > 99.99) errors[key] = 'At most 99.99';
    numbers[key] = value;
  }
  if (Object.keys(errors).length > 0) return { errors };
  return { data: { name: form.name.trim(), ...numbers }, errors };
}

/** T52: plans and their limits; a plan in use cannot be deleted. */
export function AdminPlansPage() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });
  const list = useListParams({ sort: 'createdAt', order: 'asc' });
  const plans = useListQuery([...KEY], list.apiQuery, listPlans);

  // `editing` undefined: closed; null: a new plan.
  const [editing, setEditing] = useState<AdminPlanRow | null>();
  const [form, setForm] = useState<Form>(EMPTY);
  const [showErrors, setShowErrors] = useState(false);
  const [removing, setRemoving] = useState<AdminPlanRow>();

  const { data, errors } = validate(form);
  const save = useMutation({
    mutationFn: (input: PlanInput) => (editing ? updatePlan(editing.id, input) : createPlan(input)),
    onSuccess: () => {
      setEditing(undefined);
      void refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => deletePlan(id),
    onSuccess: () => {
      setRemoving(undefined);
      void refresh();
    },
  });

  const open = (plan: AdminPlanRow | null) => {
    save.reset();
    setShowErrors(false);
    setForm(plan ? toForm(plan) : EMPTY);
    setEditing(plan);
  };

  const columns: Column<AdminPlanRow>[] = [
    {
      key: 'name',
      header: 'Plan',
      sortKey: 'name',
      cell: (p) => <span className="font-medium">{p.name}</span>,
    },
    {
      key: 'maxProjects',
      header: 'Projects',
      sortKey: 'maxProjects',
      firstOrder: 'desc',
      align: 'right',
      cell: (p) => <span className="tabular-nums">{p.maxProjects.toLocaleString()}</span>,
    },
    {
      key: 'buildMinutes',
      header: 'Build min',
      sortKey: 'buildMinutes',
      firstOrder: 'desc',
      align: 'right',
      cell: (p) => <span className="tabular-nums">{p.buildMinutes.toLocaleString()}</span>,
    },
    {
      key: 'bandwidthGb',
      header: 'Bandwidth',
      sortKey: 'bandwidthGb',
      firstOrder: 'desc',
      align: 'right',
      cell: (p) => <span className="tabular-nums">{p.bandwidthGb.toLocaleString()} GB</span>,
    },
    {
      key: 'memoryMb',
      header: 'Memory',
      sortKey: 'memoryMb',
      firstOrder: 'desc',
      align: 'right',
      cell: (p) => <span className="tabular-nums">{p.memoryMb.toLocaleString()} MB</span>,
    },
    {
      key: 'cpu',
      header: 'CPU',
      sortKey: 'cpu',
      firstOrder: 'desc',
      align: 'right',
      cell: (p) => <span className="tabular-nums">{p.cpu}</span>,
    },
    {
      key: 'users',
      header: 'Users',
      sortKey: 'users',
      firstOrder: 'desc',
      align: 'right',
      cell: (p) => <span className="tabular-nums">{p.users.toLocaleString()}</span>,
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (p) => (
        <RowActions>
          <IconAction icon="pencil" label="Edit plan" onClick={() => open(p)} />
          <IconAction
            icon="trash"
            label="Delete plan"
            tone="danger"
            onClick={() => {
              remove.reset();
              setRemoving(p);
            }}
          />
        </RowActions>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        icon="layers"
        title="Plans"
        description="Limits for each plan, and how many users are on it."
        actions={
          <Button onClick={() => open(null)}>
            <Icon name="plus" /> New plan
          </Button>
        }
      />
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Search plan name"
        active={list.search ? 1 : 0}
        onClear={list.clearFilters}
      />
      <DataTable
        columns={columns}
        rows={plans.data?.data}
        rowKey={(p) => p.id}
        sort={list.sort}
        order={list.order}
        onSort={list.toggleSort}
        loading={plans.isPending}
        fetching={plans.isFetching}
        error={plans.isError ? plans.error.message : undefined}
        empty={{
          icon: 'layers',
          title: 'No plans found',
          description: 'Try another name, or add a plan.',
        }}
      />
      {plans.data && (
        <Pagination
          meta={plans.data.meta}
          onPage={list.setPage}
          onLimit={list.setLimit}
          noun="plans"
        />
      )}

      <Dialog open={editing !== undefined} onOpenChange={(o) => !o && setEditing(undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.name}` : 'New plan'}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setShowErrors(true);
              if (data) save.mutate(data);
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="plan-name">Name</Label>
              <Input
                id="plan-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              {showErrors && errors.name && (
                <p className="text-xs text-destructive">{errors.name}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {FIELDS.map((f) => (
                <div key={f.key} className="space-y-1">
                  <Label htmlFor={`plan-${f.key}`}>{f.label}</Label>
                  <Input
                    id={`plan-${f.key}`}
                    type="number"
                    min="0"
                    step={f.step}
                    value={form[f.key]}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  />
                  {showErrors && errors[f.key] && (
                    <p className="text-xs text-destructive">{errors[f.key]}</p>
                  )}
                </div>
              ))}
            </div>
            {save.isError && <p className="text-sm text-destructive">{save.error.message}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(undefined)}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Spinner />} Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(undefined)}
        title={`Delete the ${removing?.name ?? ''} plan?`}
        description={
          removing && removing.users > 0
            ? `${removing.users} user(s) are on this plan, so it cannot be deleted yet.`
            : 'This cannot be undone.'
        }
        confirmLabel="Delete"
        destructive
        pending={remove.isPending}
        error={remove.error?.message}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </>
  );
}
