'use client';

import { useState, type SyntheticEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@deploycraft/api-client';
import { Button, Card, CardContent, CardHeader, CardTitle, Label, Textarea } from '@deploycraft/ui';

const fields = [
    ['rootCause', 'Root cause'],
    ['resolution', 'Resolution'],
    ['lessons', 'Lessons learned'],
    ['actionItems', 'Action items'],
] as const;

type Data = Record<(typeof fields)[number][0], string | null>;

function PostmortemForm({ incidentId, saved }: { incidentId: number; saved: Data | null }) {
    const queryClient = useQueryClient();
    const [form, setForm] = useState<Data>({
        rootCause: saved?.rootCause ?? '',
        resolution: saved?.resolution ?? '',
        lessons: saved?.lessons ?? '',
        actionItems: saved?.actionItems ?? '',
    });
    const save = useMutation({
        mutationFn: () =>
            apiFetch(`/incidents/${incidentId}/postmortem`, {
                method: 'PUT',
                body: JSON.stringify(
                    Object.fromEntries(fields.map(([k]) => [k, form[k]?.trim() || null])),
                ),
            }),
        onSuccess: () =>
            queryClient.invalidateQueries({ queryKey: ['incidents', 'postmortem', incidentId] }),
    });
    const submit = (e: SyntheticEvent) => {
        e.preventDefault();
        save.mutate();
    };

    return (
        <form onSubmit={submit} className="space-y-3">
            {fields.map(([k, label]) => (
                <div key={k} className="space-y-1">
                    <Label htmlFor={k}>{label}</Label>
                    <Textarea id={k} maxLength={10000} value={form[k] ?? ''}
                        onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
                </div>
            ))}
            {save.isError && <p className="text-destructive text-sm">{save.error.message}</p>}
            {save.isSuccess && <p className="text-sm">Saved.</p>}
            <Button type="submit" size="sm" disabled={save.isPending}>Save</Button>
        </form>
    );
}

export function IncidentPostmortem({ incidentId }: { incidentId: number }) {
    const query = useQuery({
        queryKey: ['incidents', 'postmortem', incidentId],
        queryFn: () => apiFetch<Data | null>(`/incidents/${incidentId}/postmortem`),
    });

    return (
        <Card>
            <CardHeader><CardTitle>Post-mortem</CardTitle></CardHeader>
            <CardContent>
                {query.isPending ? <p>Loading...</p>
                    : query.isError ? <p className="text-destructive">{query.error.message}</p>
                        : <PostmortemForm key={incidentId} incidentId={incidentId} saved={query.data} />}
            </CardContent>
        </Card>
    );
}