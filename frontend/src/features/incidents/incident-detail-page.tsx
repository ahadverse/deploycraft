'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@deploycraft/api-client';
import { Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Skeleton } from '@deploycraft/ui';
import { Siren } from 'lucide-react';
import { Detail, Details } from '@/components/details';
import { PageHeader } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { dateTime, statusLabel } from '@/lib/format';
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
    if (incident.isError) {
        return <EmptyState tone="error" title="Could not load the incident" description={incident.error.message} />;
    }

    const i = incident.data;

    return (
        <div className="mx-auto w-full max-w-5xl space-y-6">
            <PageHeader
                icon={Siren}
                back={{ href: `/incidents?project=${i.projectId}`, label: 'Incidents' }}
                title={i.title}
                badge={
                    <>
                        <StatusBadge status={i.severity} />
                        <StatusBadge status={i.status} />
                    </>
                }
                description={`${i.environment.name} · started ${dateTime(i.startedAt)}`}
            />

            <Card>
                <CardHeader><CardTitle>Details</CardTitle></CardHeader>
                <CardContent className="space-y-5">
                    <p className="whitespace-pre-wrap">{i.description ?? 'No description.'}</p>
                    <Details className="border-t pt-5">
                        <Detail label="Environment">{i.environment.name}</Detail>
                        <Detail label="Deployment">
                            <Link href={`/deployments/${i.deploymentId}`} className="text-brand hover:underline">
                                #{i.deploymentId}
                            </Link>
                        </Detail>
                        <Detail label="Release">
                            {i.releaseId ? (
                                <Link href={`/releases/${i.releaseId}`} className="text-brand hover:underline">
                                    View release
                                </Link>
                            ) : '—'}
                        </Detail>
                        <Detail label="Resolved">{dateTime(i.resolvedAt)}</Detail>
                    </Details>
                    <div className="space-y-2.5 border-t pt-5">
                        <p className="text-xs font-medium text-muted-foreground">Move it to</p>
                        <div className="flex flex-wrap gap-2">
                            {statuses.map((s) => (
                                <Button key={s} size="sm" variant={s === i.status ? 'default' : 'outline'}
                                    disabled={change.isPending || s === i.status}
                                    onClick={() => change.mutate(s)}>
                                    {statusLabel(s)}
                                </Button>
                            ))}
                        </div>
                        {change.isError && (
                            <p className="text-destructive text-sm">{change.error.message}</p>
                        )}
                    </div>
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
