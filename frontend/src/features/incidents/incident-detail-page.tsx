'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@deploycraft/api-client';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@deploycraft/ui';
import { statuses, type IncidentRow } from './api';
import { IncidentTimeline } from './incident-timeline';
import { PostmortemForm } from './postmortem-form';

function DetailContent() {
    const id = Number(useParams<{ id: string }>().id);
    const queryClient = useQueryClient();

    const incident = useQuery({
        queryKey: ['incidents', 'detail', id],
        queryFn: () => apiFetch<IncidentRow>(`/incidents/${id}`),
    });
    const change = useMutation({
        mutationFn: (status: string) =>
            apiFetch(`/incidents/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['incidents'] }),
    });

    if (incident.isPending) return <Skeleton className="h-40 w-full" />;
    if (incident.isError) return <p>{incident.error.message}</p>;

    const i = incident.data;

    return (
        <div className="mx-auto w-full max-w-5xl space-y-6">
            <Link href={`/incidents?project=${i.projectId}`} className="text-muted-foreground text-sm">
                ← Incidents
            </Link>

            <div className="flex flex-wrap items-center gap-3">
                <Badge variant="secondary">{i.severity}</Badge>
                <h1 className="text-2xl font-semibold">{i.title}</h1>
                <Badge>{i.status}</Badge>
            </div>

            <Card>
                <CardHeader><CardTitle>Status</CardTitle></CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                    {statuses.map((s) => (
                        <Button key={s} size="sm" variant={s === i.status ? 'default' : 'outline'}
                            disabled={change.isPending || s === i.status}
                            onClick={() => change.mutate(s)}>
                            {s}
                        </Button>
                    ))}
                    {change.isError && (
                        <p className="text-destructive w-full text-sm">{change.error.message}</p>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader><CardTitle>Details</CardTitle></CardHeader>
                <CardContent className="space-y-2 text-sm">
                    <p className="whitespace-pre-wrap">{i.description ?? 'No description.'}</p>
                    <p>Environment: {i.environment.name}</p>
                    <p>
                        Deployment:{' '}
                        <Link href={`/deployments/${i.deploymentId}`} className="underline">#{i.deploymentId}</Link>
                    </p>
                    <p>
                        Release:{' '}
                        {i.releaseId ? (
                            <Link href={`/releases/${i.releaseId}`} className="underline">View release</Link>
                        ) : '-'}
                    </p>
                    <p>Started: {new Date(i.startedAt).toLocaleString()}</p>
                    <p>Resolved: {i.resolvedAt ? new Date(i.resolvedAt).toLocaleString() : '-'}</p>
                </CardContent>
            </Card>

            <IncidentTimeline incidentId={i.id} />

            <PostmortemForm incidentId={i.id} />
        </div>
    );
}

export function IncidentDetailPage() {
    return (
        <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <DetailContent />
        </Suspense>
    );
}