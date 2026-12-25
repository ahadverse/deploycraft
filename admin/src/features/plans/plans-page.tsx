import type { AdminPlanRow } from '@deploycraft/shared';
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Label,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@deploycraft/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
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

const EMPTY: Form = { name: '', maxProjects: '', buildMinutes: '', bandwidthGb: '', memoryMb: '', cpu: '' };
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
    if (form[key].trim() === '' || !Number.isFinite(value) || value <= 0) errors[key] = 'Must be above 0';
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
  const plans = useQuery({ queryKey: KEY, queryFn: listPlans });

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Plans</h1>
        <Button onClick={() => open(null)}>New plan</Button>
      </div>

      {plans.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : plans.isError ? (
        <EmptyState title="Could not load plans" description={plans.error.message} />
      ) : plans.data.length === 0 ? (
        <EmptyState title="No plans" />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Projects</TableHead>
                <TableHead className="text-right">Build min</TableHead>
                <TableHead className="text-right">Bandwidth</TableHead>
                <TableHead className="text-right">Memory</TableHead>
                <TableHead className="text-right">CPU</TableHead>
                <TableHead className="text-right">Users</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {plans.data.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell className="text-right">{p.maxProjects}</TableCell>
                  <TableCell className="text-right">{p.buildMinutes}</TableCell>
                  <TableCell className="text-right">{p.bandwidthGb} GB</TableCell>
                  <TableCell className="text-right">{p.memoryMb} MB</TableCell>
                  <TableCell className="text-right">{p.cpu}</TableCell>
                  <TableCell className="text-right">{p.users}</TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button size="sm" variant="outline" onClick={() => open(p)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        remove.reset();
                        setRemoving(p);
                      }}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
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
              {showErrors && errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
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
                {save.isPending ? 'Saving…' : 'Save'}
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
    </div>
  );
}
