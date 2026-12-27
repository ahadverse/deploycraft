'use client';

import type { Project } from '@deploycraft/shared';
import { updateProjectSchema } from '@deploycraft/shared';
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label } from '@deploycraft/ui';
import { ApiRequestError } from '@deploycraft/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { updateProject } from './api';

const FIELDS = [
  { key: 'name', label: 'Name', required: true },
  { key: 'defaultBranch', label: 'Branch to deploy', required: true },
  { key: 'framework', label: 'Framework' },
  { key: 'installCommand', label: 'Install command' },
  { key: 'buildCommand', label: 'Build command' },
  { key: 'outputDirectory', label: 'Output directory' },
  { key: 'rootDirectory', label: 'Root directory' },
  { key: 'nodeVersion', label: 'Node version' },
] as const;
type Key = (typeof FIELDS)[number]['key'];

const initial = (p: Project) =>
  Object.fromEntries(FIELDS.map(({ key }) => [key, p[key] ?? ''])) as Record<Key, string>;

/** T37: name, default branch and build settings. */
export function ProjectGeneralForm({ project }: { project: Project }) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState(() => initial(project));
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: (payload: Parameters<typeof updateProject>[1]) =>
      updateProject(project.id, payload),
    onSuccess: (updated) => {
      setSaved(true);
      setValues(initial(updated));
      queryClient.setQueryData(['project', project.id], updated);
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (error) => {
      // The API names the bad field in its details.
      if (error instanceof ApiRequestError && Array.isArray(error.details)) {
        const next: Partial<Record<Key, string>> = {};
        for (const issue of error.details as { path?: string[] | string; message?: string }[]) {
          const path = Array.isArray(issue.path) ? issue.path : issue.path?.split('.');
          const field = path?.[0] as Key | undefined;
          if (field) next[field] = issue.message ?? 'Not valid';
        }
        setErrors(next);
      }
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    // Empty optional settings are cleared with null.
    const payload = Object.fromEntries(
      FIELDS.map(({ key, ...field }) => {
        const value = values[key].trim();
        return [key, value || ('required' in field ? undefined : null)];
      }),
    );
    const parsed = updateProjectSchema.safeParse(payload);
    if (!parsed.success) {
      const next: Partial<Record<Key, string>> = {};
      for (const issue of parsed.error.issues) next[issue.path[0] as Key] = issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    save.mutate(parsed.data);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>General</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
          {FIELDS.map(({ key, label }) => (
            <div key={key} className="space-y-1">
              <Label htmlFor={`project-${key}`}>{label}</Label>
              <Input
                id={`project-${key}`}
                value={values[key]}
                aria-invalid={Boolean(errors[key])}
                onChange={(e) => {
                  setSaved(false);
                  setValues((v) => ({ ...v, [key]: e.target.value }));
                }}
              />
              {errors[key] && <p className="text-xs text-destructive">{errors[key]}</p>}
            </div>
          ))}
          <div className="flex items-center gap-3 sm:col-span-2">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save'}
            </Button>
            {saved && <span className="text-sm text-emerald-600 dark:text-emerald-400">Saved</span>}
            {save.isError && <span className="text-sm text-destructive">{save.error.message}</span>}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
