'use client';

import { apiFetch } from '@deploycraft/api-client';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Label,
  Skeleton,
  Textarea,
} from '@deploycraft/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { dateTime } from '@/lib/format';

type Postmortem = {
  id: number;
  rootCause: string | null;
  resolution: string | null;
  lessons: string | null;
  actionItems: string | null;
  updatedAt: string;
  createdBy: { id: number; name: string };
};

type Fields = Pick<Postmortem, 'rootCause' | 'resolution' | 'lessons' | 'actionItems'>;

const FIELDS: { key: keyof Fields; label: string; hint: string }[] = [
  { key: 'rootCause', label: 'Root cause', hint: 'What actually went wrong?' },
  { key: 'resolution', label: 'Resolution', hint: 'How was it fixed?' },
  { key: 'lessons', label: 'Lessons learned', hint: 'What would you do differently?' },
  {
    key: 'actionItems',
    label: 'Action items',
    hint: 'One per line: what to change, and who does it.',
  },
];

const toForm = (p: Postmortem | null): Record<keyof Fields, string> => ({
  rootCause: p?.rootCause ?? '',
  resolution: p?.resolution ?? '',
  lessons: p?.lessons ?? '',
  actionItems: p?.actionItems ?? '',
});

function PostmortemEditor({ incidentId, saved }: { incidentId: number; saved: Postmortem | null }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(() => toForm(saved));
  const [editing, setEditing] = useState(saved === null);

  const save = useMutation({
    mutationFn: () => {
      // An empty box clears the field.
      const body = Object.fromEntries(
        Object.entries(form).map(([k, v]) => [k, v.trim() ? v.trim() : null]),
      );
      return apiFetch<Postmortem>(`/incidents/${incidentId}/postmortem`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['incidents', 'postmortem', incidentId], data);
      setEditing(false);
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  if (!editing && saved) {
    return (
      <div className="space-y-4">
        {FIELDS.map((f) => (
          <div key={f.key}>
            <p className="mb-1 text-xs font-medium text-muted-foreground">{f.label}</p>
            <p className="whitespace-pre-wrap text-sm">{saved[f.key] ?? '—'}</p>
          </div>
        ))}
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            Written by {saved.createdBy.name} · Last saved {dateTime(saved.updatedAt)}
          </p>
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            Edit
          </Button>
        </div>
      </div>
    );
  }

  const empty = Object.values(form).every((v) => !v.trim());

  return (
    <form onSubmit={submit} className="space-y-4">
      {FIELDS.map((f) => (
        <div key={f.key} className="space-y-1.5">
          <Label htmlFor={`pm-${f.key}`}>{f.label}</Label>
          <Textarea
            id={`pm-${f.key}`}
            rows={3}
            maxLength={10_000}
            placeholder={f.hint}
            value={form[f.key]}
            onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
          />
        </div>
      ))}
      {save.isError && <p className="text-sm text-destructive">{save.error.message}</p>}
      <div className="flex justify-end gap-2">
        {saved && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setForm(toForm(saved));
              setEditing(false);
            }}
          >
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={save.isPending || (!saved && empty)}>
          {save.isPending ? 'Saving…' : 'Save post-mortem'}
        </Button>
      </div>
    </form>
  );
}

/** T62: one post-mortem per incident: write it, save it, edit it later. */
export function PostmortemForm({ incidentId }: { incidentId: number }) {
  const postmortem = useQuery({
    queryKey: ['incidents', 'postmortem', incidentId],
    queryFn: () => apiFetch<Postmortem | null>(`/incidents/${incidentId}/postmortem`),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Post-mortem</CardTitle>
        <CardDescription>
          What happened, why, and what changes so it does not happen again.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {postmortem.isPending ? (
          <Skeleton className="h-40 w-full" />
        ) : postmortem.isError ? (
          <p className="text-sm text-destructive">{postmortem.error.message}</p>
        ) : (
          <PostmortemEditor
            key={postmortem.data?.id ?? 'new'}
            incidentId={incidentId}
            saved={postmortem.data}
          />
        )}
      </CardContent>
    </Card>
  );
}
