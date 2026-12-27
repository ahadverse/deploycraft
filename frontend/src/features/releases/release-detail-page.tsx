'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import { Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Select, Skeleton } from '@deploycraft/ui';
import { GitBranch, Tags } from 'lucide-react';
import { Detail, Details } from '@/components/details';
import { PageHeader } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { dateTime, statusLabel } from '@/lib/format';
import type { DeploymentItem, ReleaseDetail } from './api';
import { ReleaseFormDialog } from './release-form-dialog';
import { ReleaseChecklist } from './release-checklist';

function DetailContent() {
    const id = Number(useParams<{ id: string }>().id);
    const queryClient = useQueryClient();
    const [selected, setSelected] = useState('');

    const release = useQuery({
        queryKey: ['releases', 'detail', id],
        queryFn: () => apiFetch<ReleaseDetail>(`/releases/${id}`),
    });
    const projectId = release.data?.projectId;
    const options = useQuery({
        queryKey: ['releases', 'deployments', projectId],
        queryFn: () => apiFetchPage<DeploymentItem>(`/projects/${projectId}/deployments?limit=100`),
        enabled: !!projectId,
    });

    const refresh = () => queryClient.invalidateQueries({ queryKey: ['releases'] });

    const publish = useMutation({
        mutationFn: () => apiFetch(`/releases/${id}/publish`, { method: 'POST' }),
        onSuccess: refresh,
    });
    const link = useMutation({
        mutationFn: (deploymentId: number) =>
            apiFetch(`/releases/${id}/deployments`, {
                method: 'POST',
                body: JSON.stringify({ deploymentId }),
            }),
        onSuccess: () => {
            setSelected('');
            return refresh();
        },
    });
    const unlink = useMutation({
        mutationFn: (deploymentId: number) =>
            apiFetch(`/releases/${id}/deployments/${deploymentId}`, { method: 'DELETE' }),
        onSuccess: refresh,
    });

    if (release.isPending) return <Skeleton className="h-40 w-full" />;
    if (release.isError) {
        return <EmptyState tone="error" title="Could not load the release" description={release.error.message} />;
    }

    const r = release.data;
    const available = (options.data?.data ?? []).filter(
        (o) => !r.deployments.some((d) => d.id === o.id),
    );
    const error = publish.error ?? link.error ?? unlink.error ?? options.error;

    return (
        <div className="mx-auto w-full max-w-5xl space-y-6">
            <PageHeader
                icon={Tags}
                back={{ href: `/releases?project=${r.projectId}`, label: 'Releases' }}
                title={<span className="font-mono">{r.version}</span>}
                badge={<StatusBadge status={r.status} />}
                description={r.title}
                actions={
                    <>
                        <Button size="sm" variant="outline" render={<Link href={`/releases/${r.id}/trace`} />}>
                            <GitBranch />
                            Trace
                        </Button>
                        <ReleaseFormDialog projectId={r.projectId} release={r} />
                        {r.status !== 'RELEASED' && (
                            <Button size="sm" disabled={publish.isPending}
                                onClick={() => window.confirm('Publish this release?') && publish.mutate()}>
                                Publish
                            </Button>
                        )}
                    </>
                }
            />

            {error && <p className="text-destructive text-sm">{error.message}</p>}

            <Card>
                <CardHeader><CardTitle>Details</CardTitle></CardHeader>
                <CardContent className="space-y-5">
                    <Details className="lg:grid-cols-3">
                        <Detail label="Tag">{r.tag ?? '—'}</Detail>
                        <Detail label="Published">{dateTime(r.publishedAt)}</Detail>
                        <Detail label="Created">{dateTime(r.createdAt)}</Detail>
                        <Detail label="Notes" className="sm:col-span-2 lg:col-span-3">
                            <span className="font-normal whitespace-pre-wrap">{r.notes ?? '—'}</span>
                        </Detail>
                    </Details>
                </CardContent>
            </Card>

            <Card>
                <CardHeader><CardTitle>Linked deployments</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                    <div className="flex gap-2">
                        <Select aria-label="Deployment" value={selected}
                            onChange={(e) => setSelected(e.target.value)}
                            className="flex-1">
                            <option value="">Select a deployment</option>
                            {available.map((o) => (
                                <option key={o.id} value={o.id}>
                                    #{o.id} · {o.commitSha.slice(0, 7)} · {statusLabel(o.status)}
                                </option>
                            ))}
                        </Select>
                        <Button disabled={!selected || link.isPending}
                            onClick={() => link.mutate(Number(selected))}>
                            Link
                        </Button>
                    </div>

                    {r.deployments.length === 0 && <p className="text-muted-foreground">No deployments linked.</p>}
                    {r.deployments.map((d) => (
                        <div key={d.id} className="flex flex-wrap items-center gap-3 border-t pt-3">
                            <Link href={`/deployments/${d.id}`} className="font-mono text-brand hover:underline">
                                {d.commitSha.slice(0, 7)}
                            </Link>
                            <span className="flex-1">{d.environment.name}</span>
                            <StatusBadge status={d.status} />
                            <Button size="sm" variant="outline" disabled={unlink.isPending}
                                onClick={() => unlink.mutate(d.id)}>
                                Unlink
                            </Button>
                        </div>
                    ))}
                </CardContent>
            </Card>
            <ReleaseChecklist key={r.id} releaseId={r.id} changelog={r.changelog} />
        </div>
    );
}

export function ReleaseDetailPage() {
    return (
        <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <DetailContent />
        </Suspense>
    );
}
